import { convertScore, parseScoringConfig } from '../grading/scoring-scale.js';
import { Injectable, NotFoundException } from '@nestjs/common';
import { ExamTypeStatus } from '../common/enums/exam-type-status.enum.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { PublicTestQuery } from './dto/public-test.dto.js';

function visibleVersions({
  examTypeId,
  examTypeCode,
  search,
}: Partial<PublicTestQuery> = {}): Prisma.TestVersionWhereInput {
  const where: Prisma.TestVersionWhereInput = {
    status: 'published',
    published_at: { not: null },
    test: {
      archived_at: null,
      ...(examTypeId && { exam_type_id: examTypeId }),
      exam_type: {
        status: ExamTypeStatus.ACTIVE,
        ...(examTypeCode && { code: examTypeCode }),
      },
    },
  };
  if (search) {
    const keyword = search.replace(/[\\%_]/g, (char) => '\\' + char);
    where.title_snapshot = { contains: keyword, mode: 'insensitive' };
  }
  return where;
}

const fields = {
  id: true,
  title_snapshot: true,
  duration_seconds: true,
  published_at: true,
  test: {
    select: {
      id: true,
      slug: true,
      exam_type: { select: { id: true, code: true, name: true } },
    },
  },
  _count: { select: { testSections: true } },
} satisfies Prisma.TestVersionSelect;
const orderBy: Prisma.TestVersionOrderByWithRelationInput[] = [
  { published_at: 'desc' },
  { id: 'asc' },
];

function summary(
  version: Prisma.TestVersionGetPayload<{ select: typeof fields }>,
  total: number,
) {
  const { id, slug, exam_type } = version.test;
  return {
    id,
    slug,
    title: version.title_snapshot,
    exam_type,
    published_at: version.published_at,
    duration_seconds: version.duration_seconds,
    total_sections: version._count.testSections,
    total_questions: total,
  };
}

@Injectable()
export class TestLibraryService {
  constructor(private readonly prisma: PrismaService) {}

  async mine(userId: string) {
    const [saved, attempts] = await this.prisma.$transaction([
      this.prisma.savedTest.findMany({
        where: { user_id: userId },
        select: { test_id: true },
      }),
      this.prisma.attempt.findMany({
        where: { user_id: userId },
        orderBy: [{ started_at: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          status: true,
          mode: true,
          started_at: true,
          deadline_at: true,
          testVersion: { select: { test_id: true, title_snapshot: true } },
        },
      }),
    ]);
    return { saved: saved.map((row) => row.test_id), attempts };
  }

  async bookmark(user_id: string, test_id: string, saved: boolean) {
    const key = { user_id, test_id };
    if (saved) {
      const available = await this.prisma.testVersion.findFirst({
        where: { ...visibleVersions(), test_id },
        select: { id: true },
      });
      if (!available) throw new NotFoundException('Đề thi không khả dụng.');
      await this.prisma.savedTest.upsert({
        where: { user_id_test_id: key },
        create: key,
        update: {},
      });
    } else await this.prisma.savedTest.deleteMany({ where: key });
    return { saved };
  }

  findAll(query: PublicTestQuery, cards = false) {
    const { page, limit } = query;
    const where = visibleVersions(query);
    return this.prisma.$transaction(
      async (tx) => {
        const options = {
          where,
          orderBy,
          skip: (page - 1) * limit,
          take: limit,
        };
        const rows = await tx.testVersion.findMany({
          ...options,
          select: {
            ...fields,
            _count: { select: { testSections: true, attempts: true } },
            testSections: {
              orderBy: { position: 'asc' },
              select: { id: true, title: true, skill: true },
            },
          },
        });
        const total = await tx.testVersion.count({ where });
        const totalPages = Math.ceil(total / limit);
        const counts = new Map<string, number>();
        if (rows.length) {
          const grouped = await tx.question.groupBy({
            by: ['test_version_id'],
            where: { test_version_id: { in: rows.map((row) => row.id) } },
            _count: { _all: true },
          });
          for (const row of grouped)
            counts.set(row.test_version_id, row._count._all);
        }
        return {
          data: rows.map((row) => {
            const base = summary(row, counts.get(row.id) ?? 0);
            if (!cards) return base;
            return {
              ...base,
              sections: row.testSections,
              skills: [
                ...new Set(row.testSections.map((section) => section.skill)),
              ],
              attempts: row._count.attempts,
            };
          }),
          meta: {
            page,
            limit,
            total,
            totalPages,
            hasNextPage: page < totalPages,
            hasPreviousPage: page > 1,
          },
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async personal(userId: string, testId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const version = await tx.testVersion.findFirst({
          where: { ...visibleVersions(), test_id: testId },
          orderBy,
          select: { id: true, scoring_config: true },
        });
        if (!version) throw new NotFoundException('Đề thi không khả dụng.');
        const config = parseScoringConfig(version.scoring_config);
        const saved = await tx.savedTest.findUnique({
          where: { user_id_test_id: { user_id: userId, test_id: testId } },
          select: { test_id: true },
        });
        const rows = await tx.attempt.findMany({
          where: { user_id: userId, test_version_id: version.id },
          orderBy: [{ started_at: 'desc' }, { id: 'desc' }],
          select: {
            id: true,
            mode: true,
            status: true,
            started_at: true,
            deadline_at: true,
            overall_score: true,
            attemptSections: { select: { section_id: true } },
          },
        });
        return {
          saved: !!saved,
          scale: config?.overall ? config.scale : null,
          maximum: config?.overall?.at(-1)?.score ?? null,
          attempts: rows.map(({ attemptSections, overall_score, ...a }) => {
            const raw =
              a.status === 'graded'
                ? (overall_score?.toNumber() ?? null)
                : null;
            return {
              ...a,
              sectionId:
                a.mode === 'practice'
                  ? (attemptSections[0]?.section_id ?? null)
                  : null,
              score:
                raw !== null && a.mode === 'full' && config?.overall
                  ? convertScore(raw, config.overall)
                  : raw,
            };
          }),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  findOne(testId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const version = await tx.testVersion.findFirst({
          where: { ...visibleVersions(), test_id: testId },
          orderBy,
          select: {
            ...fields,
            _count: { select: { testSections: true, attempts: true } },
            testSections: {
              orderBy: { position: 'asc' },
              select: {
                id: true,
                code: true,
                title: true,
                skill: true,
                position: true,
                suggested_seconds: true,
              },
            },
          },
        });
        if (!version)
          throw new NotFoundException('Không tìm thấy đề thi đã xuất bản.');
        const grouped = await tx.question.groupBy({
          by: ['section_id'],
          where: { test_version_id: version.id },
          _count: { _all: true },
        });
        const counts = new Map(
          grouped.map((row) => [row.section_id, row._count._all]),
        );
        const sections = version.testSections.map(
          ({ id, code, title, skill, position, suggested_seconds }) => ({
            id,
            code,
            title,
            skill,
            position,
            suggested_seconds,
            total_questions: counts.get(id) ?? 0,
          }),
        );
        return {
          ...summary(
            version,
            sections.reduce((sum, row) => sum + row.total_questions, 0),
          ),
          attempts: version._count.attempts,
          sections,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}

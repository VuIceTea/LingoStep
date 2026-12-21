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

  findAll(query: PublicTestQuery) {
    const { page, limit } = query;
    const where = visibleVersions(query);
    return this.prisma.$transaction(
      async (tx) => {
        const rows = await tx.testVersion.findMany({
          where,
          orderBy,
          skip: (page - 1) * limit,
          take: limit,
          select: fields,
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
          data: rows.map((row) => summary(row, counts.get(row.id) ?? 0)),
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

  findOne(testId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const version = await tx.testVersion.findFirst({
          where: { ...visibleVersions(), test_id: testId },
          orderBy,
          select: {
            ...fields,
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
          sections,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}

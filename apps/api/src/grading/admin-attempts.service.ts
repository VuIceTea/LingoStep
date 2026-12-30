import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import type { AttemptFilters, Summary } from './dto/admin-attempt.dto.js';
const student = {
  id: true,
  status: true,
  started_at: true,
  submitted_at: true,
  overall_score: true,
  user: { select: { display_name: true, email: true } },
  testVersion: { select: { title_snapshot: true, version_no: true } },
};
@Injectable()
export class AdminAttemptsService {
  constructor(private readonly db: PrismaService) {}
  async list({ version, status, search, page, quality }: AttemptFilters) {
    const match = search?.replace(/[\\%_]/g, (c) => '\\' + c);
    const where: Prisma.AttemptWhereInput = {
      test_version_id: version,
      status,
    };
    if (match) {
      const contains = { contains: match, mode: 'insensitive' as const };
      where.OR = [
        { user: { display_name: contains } },
        { user: { email: contains } },
      ];
      const code = match.replace(/^LT-/i, '');
      if (/^[a-f0-9]{8}$/i.test(code))
        where.OR.push({
          id: {
            gte: code + '-0000-0000-0000-000000000000',
            lte: code + '-ffff-ffff-ffff-ffffffffffff',
          },
        });
      if (/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(code))
        where.OR.push({ id: code });
    }
    return this.db.$transaction(
      async (tx) => {
        const stats = await tx.$queryRaw<Summary[]>`
WITH maxima AS (SELECT section_id,sum(max_points) AS m FROM questions GROUP BY section_id),
points AS (SELECT s.attempt_id,sum(m.m) AS cap FROM attempt_sections s JOIN maxima m USING(section_id) GROUP BY s.attempt_id),
scores AS (SELECT a.*,CASE WHEN a.status='graded' THEN a.overall_score*10/nullif(p.cap,0) END AS x FROM attempts a LEFT JOIN points p ON p.attempt_id=a.id)
SELECT v.id, v.title_snapshot || ' · V' || v.version_no AS title,
count(*)::int total, count(*) FILTER(WHERE a.status='pending_review')::int pending,
count(x)::int graded, avg(x)::float8 average,count(*) FILTER(WHERE x>=5)::int passed,
(avg(extract(epoch from (submitted_at-started_at))) FILTER(WHERE x IS NOT NULL)/60)::float8 AS minutes,
ARRAY[count(*) FILTER(WHERE x<4),count(*) FILTER(WHERE x>=4 AND x<6),count(*) FILTER(WHERE x>=6 AND x<8),count(*) FILTER(WHERE x>=8 AND x<9),count(*) FILTER(WHERE x>=9)]::int[] bins
FROM scores a JOIN test_versions v ON v.id=a.test_version_id GROUP BY v.id ORDER BY max(started_at) DESC`;
        if (quality) {
          const hard = await tx.$queryRaw<
            {
              version: string;
              prompt: string;
              part: string;
              total: number;
              wrong: number;
              number: number;
            }[]
          >`
WITH ranked AS (SELECT q.*, row_number() OVER(PARTITION BY q.section_id ORDER BY g.position,q.position)::int AS num FROM questions q JOIN question_groups g ON g.id=q.group_id),
rates AS (SELECT a.test_version_id AS version,q.id,q.num AS number,left(q.prompt_md,180) AS prompt,t.title AS part,count(*)::int total,count(*) FILTER(WHERE b.is_correct IS NOT TRUE)::int wrong
FROM attempts a JOIN attempt_sections s ON s.attempt_id=a.id JOIN test_sections t ON t.id=s.section_id JOIN ranked q ON q.section_id=t.id LEFT JOIN attempt_answers b ON b.attempt_id=a.id AND b.question_id=q.id
WHERE a.status='graded' AND t.grading_mode<>'manual' ${version ? Prisma.sql`AND a.test_version_id=${version}::uuid` : Prisma.empty}
GROUP BY a.test_version_id,q.id,q.num,q.prompt_md,t.title)
SELECT * FROM rates ORDER BY wrong::float8/total DESC,total DESC,id LIMIT 10`;
          return { stats, hard, rows: [], total: 0 };
        }
        const total = await tx.attempt.count({ where });
        const rows = await tx.attempt.findMany({
          where,
          orderBy: [{ started_at: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * 8,
          take: 8,
          select: student,
        });
        return { stats, rows, total, hard: [] };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
  async detail(id: string) {
    const attempt = await this.db.attempt.findUnique({
      where: { id },
      select: {
        ...student,
        attemptSections: {
          orderBy: { testSection: { position: 'asc' } },
          select: {
            section_id: true,
            grading_status: true,
            raw_points: true,
            teacherReviews: {
              orderBy: { revision_no: 'desc' },
              take: 1,
              select: { feedback: true },
            },
            attemptAnswers: {
              select: {
                question_id: true,
                answer_date: true,
                is_correct: true,
                awarded_points: true,
                media_id: true,
              },
            },
            testSection: {
              select: {
                title: true,
                grading_mode: true,
                questionGroups: {
                  orderBy: { position: 'asc' },
                  select: {
                    prompt_md: true,
                    questions: {
                      orderBy: { position: 'asc' },
                      select: {
                        id: true,
                        prompt_md: true,
                        max_points: true,
                        choice_config: true,
                        answerKeys: { take: 1, select: { key_data: true } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!attempt) throw new NotFoundException('Không tìm thấy lượt thi.');
    const { attemptSections, ...row } = attempt;
    return {
      ...row,
      sections:
        row.status === 'in_progress'
          ? []
          : attemptSections.map((s) => {
              const answers = new Map(
                s.attemptAnswers.map((a) => [a.question_id, a]),
              );
              const questions = s.testSection.questionGroups.flatMap((g) =>
                g.questions.map((q, i) => ({
                  id: q.id,
                  context: i === 0 ? g.prompt_md : null,
                  prompt: q.prompt_md,
                  points: Number(q.max_points),
                  choices: q.choice_config,
                  key: q.answerKeys[0]?.key_data,
                  answer: answers.get(q.id),
                })),
              );
              return {
                id: s.section_id,
                title: s.testSection.title,
                manual: s.testSection.grading_mode === 'manual',
                status: s.grading_status,
                score: s.raw_points,
                feedback: s.teacherReviews[0]?.feedback,
                max:
                  questions.reduce(
                    (n, q) => n + Math.round(q.points * 100),
                    0,
                  ) / 100,
                questions,
              };
            }),
    };
  }
}

import type { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { gradeStored } from './grade-stored.js';
import { GradingService } from './grading.service.js';
import { TeacherReviewService } from './teacher-review.service.js';
import { attemptResult } from '../test-attempts/attempt-result.js';
const decimal = (n: number) => ({ toNumber: () => n });
it('grades automatically, reviews a manual section and returns scaled results', async () => {
  const auto = {
    section_id: 'r',
    grading_status: 'pending',
    raw_points: null as ReturnType<typeof decimal> | null,
    scaled_points: null,
    testSection: {
      code: 'READING',
      title: 'Reading',
      position: 1,
      grading_mode: 'auto',
      questionGroups: [
        {
          questions: [
            {
              id: 'q',
              type: 'choice',
              subtype: 'single',
              choice_config: { choices: ['A', 'B'] },
              max_points: decimal(2),
              answerKeys: [{ key_data: { correctIndexes: [1] } }],
            },
          ],
        },
      ],
    },
  };
  const manual = {
    section_id: 'w',
    grading_status: 'pending',
    raw_points: null as ReturnType<typeof decimal> | null,
    scaled_points: null,
    testSection: {
      code: 'WRITING',
      title: 'Writing',
      position: 2,
      grading_mode: 'manual',
      questionGroups: [
        {
          questions: [
            {
              id: 'essay',
              type: 'essay',
              max_points: decimal(8),
              answerKeys: [],
            },
          ],
        },
      ],
    },
  };
  const state = {
    id: 'a',
    status: 'submitted',
    overall_score: null as ReturnType<typeof decimal> | null,
    submitted_at: new Date(),
    graded_at: null,
    completion_reason: 'manual',
    attemptSections: [auto, manual],
    testVersion: {
      scoring_config: {
        scale: 'IELTS',
        sections: {
          READING: [
            { minRaw: 0, score: 0 },
            { minRaw: 2, score: 7 },
          ],
        },
        overall: [
          { minRaw: 0, score: 0 },
          { minRaw: 8, score: 6 },
        ],
      },
    },
  };
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'a' }]),
    attempt: {
      findUnique: vi.fn(async () => state),
      findFirst: vi.fn(async () => state),
      update: vi.fn(async ({ data }: any) => {
        state.status = data.status;
        state.overall_score =
          data.overall_score === null ? null : decimal(data.overall_score);
        return state;
      }),
    },
    attemptAnswer: {
      findMany: vi.fn(async () => [
        { question_id: 'q', answer_date: { type: 'choice', indexes: [1] } },
      ]),
      update: vi.fn(),
    },
    attemptSection: {
      update: vi.fn(async ({ where, data }: any) => {
        const section = state.attemptSections.find(
          (s) => s.section_id === where.attempt_id_section_id.section_id,
        )!;
        section.raw_points = decimal(data.raw_points);
        section.grading_status = data.grading_status;
        return section;
      }),
    },
    teacherReview: {
      findFirst: vi.fn(async () => null),
      create: vi.fn(async () => ({ id: 'review', revision_no: 1 })),
    },
  };
  const client = tx as unknown as Prisma.TransactionClient;
  await gradeStored(client, new GradingService(), 'a');
  expect(state.status).toBe('pending_review');
  expect(state.overall_score).toBeNull();
  expect(auto.raw_points?.toNumber()).toBe(2);
  const prisma = {
    $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService;
  await new TeacherReviewService(prisma).review('teacher', 'a', 'w', {
    sectionScore: 6,
    feedback: 'Good',
    criterionScores: {},
  });
  expect(state.status).toBe('graded');
  const result = await attemptResult(client, 'student', 'a');
  expect(result.overall_score).toBe(8);
  expect(result.scaled_score).toBe(6);
  expect(result.sections[0].scaled_points).toBe(7);
  expect(tx.teacherReview.create).toHaveBeenCalledTimes(1);
});

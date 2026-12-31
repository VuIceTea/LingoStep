import { TeacherReviewService } from './teacher-review.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
function setup() {
  const section = {
    section_id: 's',
    grading_status: 'pending',
    raw_points: null,
    testSection: {
      grading_mode: 'manual',
      questionGroups: [{ questions: [{ max_points: { toNumber: () => 10 } }] }],
    },
  };
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'a' }]),
    attempt: {
      findFirst: vi
        .fn()
        .mockResolvedValue({
          status: 'pending_review',
          attemptSections: [section],
        }),
      update: vi.fn(),
    },
    teacherReview: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'r', revision_no: 1 }),
    },
    attemptSection: { update: vi.fn() },
  };
  const prisma = {
    $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService;
  const service = new TeacherReviewService(prisma);
  return {
    tx,
    run: (score = 8) =>
      service.review('teacher', 'a', 's', {
        sectionScore: score,
        feedback: 'Good',
        criterionScores: {},
      }),
  };
}
it('saves review and finalizes the total', async () => {
  const { tx, run } = setup();
  expect(await run()).toMatchObject({ status: 'graded', revision_no: 1 });
  expect(tx.attempt.update.mock.calls[0][0].data).toMatchObject({
    overall_score: 8,
    status: 'graded',
  });
  expect(
    tx.attempt.findFirst.mock.calls[0][0].where.enrollment.course.assignments.some.teacher_id,
  ).toBe('teacher');
});
it('rejects excessive scores', async () => {
  const { run } = setup();
  await expect(run(11)).rejects.toBeInstanceOf(BadRequestException);
});
it('rejects unowned attempts', async () => {
  const { tx, run } = setup();
  tx.attempt.findFirst.mockResolvedValue(null);
  await expect(run()).rejects.toBeInstanceOf(NotFoundException);
});
it('rejects attempts outside review', async () => {
  const { tx, run } = setup();
  tx.attempt.findFirst.mockResolvedValue({ status: 'graded' });
  await expect(run()).rejects.toBeInstanceOf(ConflictException);
});

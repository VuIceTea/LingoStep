import { gradeStored } from './grade-stored.js';
import { GradingService } from './grading.service.js';
import type { Prisma } from '../generated/prisma/client.js';
function setup(manual = false) {
  const question = {
    id: 'q',
    type: manual ? 'essay' : 'choice',
    subtype: 'single',
    choice_config: { choices: ['A', 'B'] },
    max_points: { toNumber: () => 2 },
    answerKeys: [{ key_data: { correctIndexes: [1] } }],
  };
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'a' }]),
    attempt: {
      findUnique: vi
        .fn()
        .mockResolvedValue({
          status: 'submitted',
          attemptSections: [
            {
              section_id: 's',
              testSection: {
                grading_mode: manual ? 'manual' : 'auto',
                questionGroups: [{ questions: [question] }],
              },
            },
          ],
        }),
      update: vi.fn(),
    },
    attemptAnswer: {
      findMany: vi
        .fn()
        .mockResolvedValue([
          { question_id: 'q', answer_date: { type: 'choice', indexes: [1] } },
        ]),
      update: vi.fn(),
    },
    attemptSection: { update: vi.fn() },
  };
  return {
    tx,
    run: () =>
      gradeStored(
        tx as unknown as Prisma.TransactionClient,
        new GradingService(),
        'a',
      ),
  };
}
it('persists automatic section and total scores', async () => {
  const { tx, run } = setup();
  await run();
  expect(tx.attemptAnswer.update.mock.calls[0][0].data).toEqual({
    is_correct: true,
    awarded_points: 2,
  });
  expect(tx.attempt.update.mock.calls[0][0].data).toMatchObject({
    status: 'graded',
    overall_score: 2,
  });
});
it('leaves essays for manual review', async () => {
  const { tx, run } = setup(true);
  await run();
  expect(tx.attemptAnswer.update).not.toHaveBeenCalled();
  expect(tx.attempt.update.mock.calls[0][0].data).toMatchObject({
    status: 'pending_review',
    overall_score: null,
  });
});

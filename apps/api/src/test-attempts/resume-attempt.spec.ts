import { NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { resumeAttempt } from './resume-attempt.js';
import { readAttemptContent } from './attempt-content.js';
vi.mock('./attempt-content.js', () => ({ readAttemptContent: vi.fn() }));
it('returns saved answers after ownership validation', async () => {
  vi.mocked(readAttemptContent).mockResolvedValue({
    id: 'a',
    revision: 2,
  } as Awaited<ReturnType<typeof readAttemptContent>>);
  const findMany = vi
    .fn()
    .mockResolvedValue([
      {
        question_id: 'q',
        answer_date: { type: 'choice', indexes: [1] },
        saved_at: new Date(0),
      },
    ]);
  const tx = {
    attemptAnswer: { findMany },
  } as unknown as Prisma.TransactionClient;
  const result = await resumeAttempt(tx, 'u', 'a');
  expect(readAttemptContent).toHaveBeenCalledWith(tx, 'u', 'a');
  expect(findMany.mock.calls[0][0].where).toEqual({ attempt_id: 'a' });
  expect(result.answers[0].answer).toEqual({ type: 'choice', indexes: [1] });
});
it('never loads answers for another student', async () => {
  vi.mocked(readAttemptContent).mockRejectedValue(new NotFoundException());
  const findMany = vi.fn();
  await expect(
    resumeAttempt(
      { attemptAnswer: { findMany } } as unknown as Prisma.TransactionClient,
      'other',
      'a',
    ),
  ).rejects.toBeInstanceOf(NotFoundException);
  expect(findMany).not.toHaveBeenCalled();
});

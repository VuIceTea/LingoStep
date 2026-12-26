import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { autosave } from './autosave.js';
import { autosaveSchema } from './dto/autosave.dto.js';
vi.mock('./save-answer.js', () => ({
  saveAnswer: vi.fn().mockResolvedValue({ saved_at: new Date() }),
}));
import { saveAnswer } from './save-answer.js';
function setup() {
  const tx = {
    attemptAnswer: { deleteMany: vi.fn() },
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'a' }]),
    attempt: {
      findUnique: vi.fn().mockResolvedValue({
        revision: 3,
        status: 'in_progress',
        deadline_at: null,
      }),
      update: vi.fn().mockResolvedValue({ revision: 4 }),
    },
  };
  const dto = {
    revision: 3,
    answers: [
      { questionId: 'q', answer: { type: 'text' as const, text: 'hello' } },
    ],
  };
  return {
    tx,
    dto,
    run: () =>
      autosave(tx as unknown as Prisma.TransactionClient, 'u', 'a', dto),
  };
}
it('saves the batch and increments revision once', async () => {
  const { tx, run } = setup();
  expect(await run()).toMatchObject({ revision: 4, count: 1 });
  expect(saveAnswer).toHaveBeenCalledWith(
    tx,
    'u',
    'a',
    'q',
    { type: 'text', text: 'hello' },
    false,
  );
  expect(tx.attempt.update).toHaveBeenCalledTimes(1);
});
it('rejects stale revisions before writing', async () => {
  const { tx, run } = setup();
  tx.attempt.findUnique.mockResolvedValue({
    revision: 4,
    status: 'in_progress',
  });
  await expect(run()).rejects.toBeInstanceOf(ConflictException);
  expect(tx.attempt.update).not.toHaveBeenCalled();
});
it('rejects foreign attempts', async () => {
  const { tx, run } = setup();
  tx.$queryRaw.mockResolvedValue([]);
  await expect(run()).rejects.toBeInstanceOf(NotFoundException);
});
it('rejects expired attempts', async () => {
  const { tx, run } = setup();
  tx.attempt.findUnique.mockResolvedValue({
    revision: 3,
    status: 'in_progress',
    deadline_at: new Date(0),
  });
  await expect(run()).rejects.toBeInstanceOf(ConflictException);
});
it('rejects duplicate question ids', () => {
  const row = {
    questionId: '00000000-0000-4000-8000-000000000001',
    answer: { type: 'text', text: 'x' },
  };
  expect(
    autosaveSchema.safeParse({ revision: 1, answers: [row, row] }).success,
  ).toBe(false);
});

it('clears only the selected answer in the owned attempt', async () => {
  const { tx } = setup();
  await autosave(tx as unknown as Prisma.TransactionClient, 'u', 'a', {
    revision: 3,
    answers: [{ questionId: 'q', answer: null }],
  });
  expect(tx.attemptAnswer.deleteMany).toHaveBeenCalledWith({
    where: { attempt_id: 'a', question_id: 'q' },
  });
  expect(tx.attempt.update).toHaveBeenCalledOnce();
});

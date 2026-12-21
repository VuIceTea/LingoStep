import { submitAttempt } from './submit-attempt.js';
import { NotFoundException, ConflictException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
function setup() {
  const attempt = {
    id: 'a',
    status: 'in_progress',
    deadline_at: null as Date | null,
    submitted_at: null,
    completion_reason: null,
    revision: 1,
  };
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'a' }]),
    attempt: {
      findUnique: vi.fn().mockResolvedValue(attempt),
      update: vi.fn().mockResolvedValue({ status: 'submitted', revision: 2 }),
    },
  };
  return {
    attempt,
    tx,
    run: (expired = false) =>
      submitAttempt(
        tx as unknown as Prisma.TransactionClient,
        'u',
        'a',
        expired,
      ),
  };
}
it('submits manually once', async () => {
  const { tx, run } = setup();
  await run();
  expect(tx.attempt.update.mock.calls[0][0].data.completion_reason).toBe(
    'manual',
  );
});
it('records timeout at deadline', async () => {
  const { tx, run, attempt } = setup();
  attempt.deadline_at = new Date(0);
  await run();
  expect(tx.attempt.update.mock.calls[0][0].data).toMatchObject({
    completion_reason: 'timeout',
    submitted_at: new Date(0),
  });
});
it('is idempotent', async () => {
  const { tx, run, attempt } = setup();
  tx.attempt.findUnique.mockResolvedValue({ ...attempt, status: 'submitted' });
  await run();
  expect(tx.attempt.update).not.toHaveBeenCalled();
});
it('leaves active attempts alone during timeout checks', async () => {
  const { tx, run } = setup();
  await run(true);
  expect(tx.attempt.update).not.toHaveBeenCalled();
});
it('rejects foreign and closed attempts', async () => {
  const { tx, run } = setup();
  tx.$queryRaw.mockResolvedValueOnce([]);
  await expect(run()).rejects.toBeInstanceOf(NotFoundException);
  tx.attempt.findUnique.mockResolvedValue({ status: 'cancelled' });
  await expect(run()).rejects.toBeInstanceOf(ConflictException);
});

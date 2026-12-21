import { AttemptExpiryWorker } from './attempt-expiry.worker.js';
import type { PrismaService } from '../prisma/prisma.service.js';
it('runs the expiry update and releases its guard', async () => {
  const execute = vi.fn().mockResolvedValue(2);
  const worker = new AttemptExpiryWorker({
    $executeRaw: execute,
  } as unknown as PrismaService);
  await worker.sweep();
  await worker.sweep();
  expect(execute).toHaveBeenCalledTimes(2);
  const sql = execute.mock.calls[0][0].join('');
  expect(sql).toContain("status = 'in_progress'");
  expect(sql).toContain('deadline_at <= CURRENT_TIMESTAMP');
});
it('does not overlap sweeps', async () => {
  let release!: () => void;
  const execute = vi.fn(
    () =>
      new Promise<void>((r) => {
        release = r;
      }),
  );
  const worker = new AttemptExpiryWorker({
    $executeRaw: execute,
  } as unknown as PrismaService);
  const pending = worker.sweep();
  await worker.sweep();
  expect(execute).toHaveBeenCalledTimes(1);
  release();
  await pending;
});

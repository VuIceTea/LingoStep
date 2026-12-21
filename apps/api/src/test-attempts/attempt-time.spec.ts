import { timeSnapshot, attemptTime } from './attempt-time.js';
import { NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
it('reports remaining server time', () => {
  expect(
    timeSnapshot(
      { status: 'in_progress', deadline_at: new Date(5000) },
      new Date(1000),
    ),
  ).toEqual({
    server_time: new Date(1000),
    deadline_at: new Date(5000),
    remaining_ms: 4000,
    can_answer: true,
  });
});
it('clamps expired time and disables answers', () => {
  expect(
    timeSnapshot(
      { status: 'in_progress', deadline_at: new Date(1000) },
      new Date(2000),
    ),
  ).toMatchObject({ remaining_ms: 0, can_answer: false });
});
it('handles untimed and completed attempts', () => {
  expect(
    timeSnapshot({ status: 'submitted', deadline_at: null }, new Date()),
  ).toMatchObject({ remaining_ms: null, can_answer: false });
});
it('requires ownership', async () => {
  const findUnique = vi.fn().mockResolvedValue(null);
  await expect(
    attemptTime(
      { attempt: { findUnique } } as unknown as Prisma.TransactionClient,
      'u',
      'a',
    ),
  ).rejects.toBeInstanceOf(NotFoundException);
  expect(findUnique.mock.calls[0][0].where).toEqual({ id: 'a', user_id: 'u' });
});

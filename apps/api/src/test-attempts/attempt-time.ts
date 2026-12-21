import { NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
export function timeSnapshot(
  attempt: { status: string; deadline_at: Date | null },
  now: Date,
) {
  const remainingMs = attempt.deadline_at
    ? Math.max(0, attempt.deadline_at.getTime() - now.getTime())
    : null;
  return {
    server_time: now,
    deadline_at: attempt.deadline_at,
    remaining_ms: remainingMs,
    can_answer:
      attempt.status === 'in_progress' &&
      (remainingMs === null || remainingMs > 0),
  };
}
export async function attemptTime(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
) {
  const attempt = await tx.attempt.findUnique({
    where: { id, user_id: userId },
    select: { status: true, deadline_at: true },
  });
  if (!attempt) throw new NotFoundException('Không tìm thấy lượt thi.');
  return timeSnapshot(attempt, new Date());
}

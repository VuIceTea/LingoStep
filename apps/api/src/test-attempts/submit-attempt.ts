import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
export async function submitAttempt(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
  expiredOnly = false,
) {
  const locked = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM attempts WHERE id = ${id}::uuid AND user_id = ${userId}::uuid FOR UPDATE`;
  if (!locked.length) throw new NotFoundException('Không tìm thấy lượt thi.');
  const select = {
    id: true,
    status: true,
    deadline_at: true,
    submitted_at: true,
    completion_reason: true,
    revision: true,
  } as const;
  const attempt = await tx.attempt.findUnique({
    where: { id, user_id: userId },
    select,
  });
  if (!attempt) throw new NotFoundException('Không tìm thấy lượt thi.');
  if (['submitted','graded','pending_review'].includes(attempt.status)) return attempt;
  if (attempt.status !== 'in_progress')
    throw new ConflictException('Lượt thi không thể nộp.');
  const now = new Date(),
    expired =
      !!attempt.deadline_at && attempt.deadline_at.getTime() <= now.getTime();
  if (expiredOnly && !expired) return attempt;
  return tx.attempt.update({
    where: { id },
    data: {
      status: 'submitted',
      submitted_at: expired ? attempt.deadline_at : now,
      completion_reason: expired ? 'timeout' : 'manual',
      revision: { increment: 1 },
    },
    select,
  });
}

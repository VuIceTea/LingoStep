import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import type { AutosaveDto } from './dto/autosave.dto.js';
import { saveAnswer } from './save-answer.js';
export async function autosave(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
  dto: AutosaveDto,
) {
  const locked = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM attempts WHERE id = ${id}::uuid AND user_id = ${userId}::uuid FOR UPDATE`;
  if (!locked.length) throw new NotFoundException('Không tìm thấy lượt thi.');
  const attempt = await tx.attempt.findUnique({
    where: { id, user_id: userId },
    select: { revision: true, status: true, deadline_at: true },
  });
  if (!attempt) throw new NotFoundException('Không tìm thấy lượt thi.');
  if (
    attempt.status !== 'in_progress' ||
    (attempt.deadline_at && attempt.deadline_at.getTime() <= Date.now())
  )
    throw new ConflictException('Lượt thi đã kết thúc hoặc hết thời gian.');
  if (attempt.revision !== dto.revision)
    throw new ConflictException({
      message: 'Phiên bản bài làm đã thay đổi.',
      revision: attempt.revision,
    });
  let revision = attempt.revision;
  let saved_at = new Date();
  for (const row of dto.answers) {
    if (row.answer === null) {
      await tx.attemptAnswer.deleteMany({
        where: { attempt_id: id, question_id: row.questionId },
      });
      saved_at = new Date();
      continue;
    }
    const result = await saveAnswer(
      tx,
      userId,
      id,
      row.questionId,
      row.answer,
      false,
    );
    saved_at = result.saved_at;
  }
  const updated = await tx.attempt.update({
    where: { id },
    data: { revision: { increment: 1 } },
    select: { revision: true },
  });
  revision = updated.revision;
  return { revision, saved_at, count: dto.answers.length };
}

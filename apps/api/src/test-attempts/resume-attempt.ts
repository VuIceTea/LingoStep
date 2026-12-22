import type { Prisma } from '../generated/prisma/client.js';
import { readAttemptContent } from './attempt-content.js';
import { answerSchema } from './dto/answer.dto.js';
export async function resumeAttempt(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
) {
  const content = await readAttemptContent(tx, userId, id);
  const rows = await tx.attemptAnswer.findMany({
    where: { attempt_id: id },
    select: { question_id: true, answer_date: true, saved_at: true },
    orderBy: { question_id: 'asc' },
  });
  const answers = rows.map((row) => ({
    question_id: row.question_id,
    answer: answerSchema.parse(row.answer_date),
    saved_at: row.saved_at,
  }));
  return { ...content, answers };
}

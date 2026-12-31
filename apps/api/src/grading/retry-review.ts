import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';

const rowSchema = z.object({
  question_id: z.string(), state: z.enum(['correct', 'incorrect', 'unanswered', 'pending']),
  is_correct: z.boolean().nullable(), awarded_points: z.number().nullable(),
  max_points: z.number(), feedback: z.string().optional(),
});
const resultSchema = z.object({
  total: z.number(), correct: z.number(), incorrect: z.number(), unanswered: z.number(), pending: z.number(),
  max_points: z.number(), awarded_points: z.number().nullable(), percentage: z.number().nullable(),
  questions: z.array(rowSchema),
});

export async function reviewRetryAnswer(
  tx: Prisma.TransactionClient, reviewerId: string, retryId: string, questionId: string,
  dto: { awardedPoints: number; feedback: string }, admin: boolean,
) {
  const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM retry_sessions WHERE id = ${retryId}::uuid FOR UPDATE`;
  if (!locked.length) throw new NotFoundException('Không tìm thấy lượt ôn.');
  const session = await tx.retrySession.findFirst({
    where: { id: retryId, ...(!admin && { sourceAttempt: { enrollment: { course: { assignments: { some: { teacher_id: reviewerId,rights:{hasEvery:['course.read','grade']} } } } } } }) },
    select: { status: true, result: true },
  });
  if (!session) throw new NotFoundException('Không tìm thấy lượt ôn.');
  if (session.status !== 'pending_review') throw new ConflictException('Lượt ôn không chờ chấm.');
  const parsed = resultSchema.safeParse(session.result);
  if (!parsed.success) throw new ConflictException('Kết quả lượt ôn không hợp lệ.');
  const result = parsed.data;
  const row = result.questions.find(q => q.question_id === questionId);
  if (!row) throw new NotFoundException('Không tìm thấy câu hỏi trong lượt ôn.');
  if (row.state !== 'pending') throw new ConflictException('Câu hỏi không chờ chấm.');
  if (dto.awardedPoints > row.max_points) throw new BadRequestException('Điểm vượt mức tối đa.');
  const answer = await tx.retryAnswer.findUnique({
    where: { retry_session_id_question_id: { retry_session_id: retryId, question_id: questionId } },
    select: { question_id: true },
  });
  if (!answer) throw new ConflictException('Không tìm thấy câu trả lời cần chấm.');
  const review = await tx.retryReview.create({
    data: { retry_session_id: retryId, question_id: questionId, reviewer_id: reviewerId,
      awarded_points: dto.awardedPoints, feedback: dto.feedback },
    select: { id: true, created_at: true },
  });
  const correct = dto.awardedPoints === row.max_points;
  await tx.retryAnswer.update({
    where: { retry_session_id_question_id: { retry_session_id: retryId, question_id: questionId } },
    data: { awarded_points: dto.awardedPoints, is_correct: correct },
  });
  row.state = correct ? 'correct' : 'incorrect';
  row.is_correct = correct;
  row.awarded_points = dto.awardedPoints;
  row.feedback = dto.feedback;
  result.correct = result.questions.filter(q => q.state === 'correct').length;
  result.incorrect = result.questions.filter(q => q.state === 'incorrect').length;
  result.pending = result.questions.filter(q => q.state === 'pending').length;
  const earned = result.questions.reduce((n, q) => n + Math.round((q.awarded_points ?? 0) * 100), 0);
  const max = Math.round(result.max_points * 100);
  result.awarded_points = result.pending ? null : earned / 100;
  result.percentage = result.pending || !max ? null : Math.round(earned / max * 10000) / 100;
  const status = result.pending ? 'pending_review' : 'graded';
  await tx.retrySession.update({ where: { id: retryId }, data: { status, result } });
  return { ...review, status, result };
}

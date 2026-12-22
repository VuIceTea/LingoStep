import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';
import type { GradingService } from '../grading/grading.service.js';
import type { AnswerDto } from './dto/answer.dto.js';

const choices = z.object({ choices: z.array(z.string()) });

async function lockSession(tx: Prisma.TransactionClient, userId: string, sourceId: string, retryId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT r.id FROM retry_sessions r
    JOIN attempts a ON a.id = r.source_attempt_id
    WHERE r.id = ${retryId}::uuid AND a.id = ${sourceId}::uuid AND a.user_id = ${userId}::uuid
    FOR UPDATE OF r`;
  if (!rows.length) throw new NotFoundException('Không tìm thấy lượt ôn.');
  const session = await tx.retrySession.findUnique({ where: { id: retryId } });
  if (!session) throw new NotFoundException('Không tìm thấy lượt ôn.');
  return session;
}

export async function saveRetryAnswer(
  tx: Prisma.TransactionClient, userId: string, sourceId: string, retryId: string, questionId: string, dto: AnswerDto,
) {
  const session = await lockSession(tx, userId, sourceId, retryId);
  if (session.status !== 'in_progress') throw new ConflictException('Lượt ôn đã nộp.');
  if (!session.question_ids.includes(questionId)) throw new NotFoundException('Không tìm thấy câu hỏi trong lượt ôn.');
  const q = await tx.question.findUnique({
    where: { id: questionId }, select: { type: true, subtype: true, choice_config: true },
  });
  if (!q) throw new NotFoundException('Không tìm thấy câu hỏi.');
  if (dto.type === 'choice') {
    const config = choices.safeParse(q.choice_config);
    if (q.type !== 'choice' || !config.success ||
      dto.indexes.some(i => i >= config.data.choices.length) ||
      (q.subtype === 'single' && dto.indexes.length !== 1))
      throw new BadRequestException('Lựa chọn không hợp lệ.');
  } else if (!['fill_blank', 'essay'].includes(q.type)) {
    throw new BadRequestException('Câu hỏi không nhận văn bản.');
  }
  const now = new Date();
  await tx.retryAnswer.upsert({
    where: { retry_session_id_question_id: { retry_session_id: retryId, question_id: questionId } },
    create: { retry_session_id: retryId, question_id: questionId, answer: dto, saved_at: now },
    update: { answer: dto, saved_at: now },
  });
  return { question_id: questionId, saved_at: now };
}

export async function submitRetry(
  tx: Prisma.TransactionClient, grading: GradingService, userId: string, sourceId: string, retryId: string,
) {
  const session = await lockSession(tx, userId, sourceId, retryId);
  if (session.status !== 'in_progress') {
    if (session.result == null) throw new ConflictException('Lượt ôn không thể nộp.');
    return { id: retryId, status: session.status, submitted_at: session.submitted_at, result: session.result };
  }
  const questions = await tx.question.findMany({
    where: { id: { in: session.question_ids } },
    select: {
      id: true, type: true, subtype: true, choice_config: true, max_points: true,
      answerKeys: { select: { key_data: true } },
      questionGroup: { select: { testSection: { select: { grading_mode: true } } } },
    },
  });
  const byId = new Map(questions.map(q => [q.id, q]));
  const answers = await tx.retryAnswer.findMany({ where: { retry_session_id: retryId } });
  const answersById = new Map(answers.map(a => [a.question_id, a]));
  const rows = [];
  let earnedCents = 0, maxCents = 0, correct = 0, incorrect = 0, unanswered = 0, pending = 0;
  for (const id of session.question_ids) {
    const q = byId.get(id);
    if (!q) throw new ConflictException('Câu hỏi của lượt ôn không còn tồn tại.');
    const max = q.max_points.toNumber();
    maxCents += Math.round(max * 100);
    const answer = answersById.get(id);
    let isCorrect: boolean | null = null;
    let points: number | null = 0;
    let state: 'correct' | 'incorrect' | 'unanswered' | 'pending';
    if (!answer) {
      state = 'unanswered'; unanswered++;
    } else if (q.questionGroup.testSection.grading_mode === 'manual' || grading.methodFor(q.type) !== 'automatic') {
      state = 'pending'; pending++; points = null;
    } else {
      const key = q.answerKeys[0]?.key_data;
      let grade;
      if (q.type === 'choice') {
        const config = choices.safeParse(q.choice_config);
        grade = grading.gradeChoice({
          subtype: q.subtype === 'multiple' ? 'multiple' : 'single',
          choiceCount: config.success ? config.data.choices.length : 0,
          maxPoints: max, key, answer: answer.answer,
        });
      } else grade = grading.gradeFillBlank({ maxPoints: max, key, answer: answer.answer });
      isCorrect = grade.isCorrect; points = grade.awardedPoints;
      state = isCorrect ? 'correct' : 'incorrect';
      if (isCorrect) correct++; else incorrect++;
    }
    earnedCents += Math.round((points ?? 0) * 100);
    if (answer) await tx.retryAnswer.update({
      where: { retry_session_id_question_id: { retry_session_id: retryId, question_id: id } },
      data: { is_correct: isCorrect, awarded_points: points },
    });
    rows.push({ question_id: id, state, is_correct: isCorrect, awarded_points: points, max_points: max });
  }
  const result = {
    total: rows.length, correct, incorrect, unanswered, pending,
    max_points: maxCents / 100, awarded_points: pending ? null : earnedCents / 100,
    percentage: pending || !maxCents ? null : Math.round(earnedCents / maxCents * 10000) / 100,
    questions: rows,
  };
  const status = pending ? 'pending_review' : 'graded';
  const submittedAt = new Date();
  await tx.retrySession.update({
    where: { id: retryId }, data: { status, submitted_at: submittedAt, result },
  });
  return { id: retryId, status, submitted_at: submittedAt, result };
}

export async function retryResult(tx: Prisma.TransactionClient, userId: string, sourceId: string, retryId: string) {
  const session = await tx.retrySession.findFirst({
    where: { id: retryId, source_attempt_id: sourceId, sourceAttempt: { user_id: userId } },
    select: { id: true, status: true, submitted_at: true, result: true },
  });
  if (!session) throw new NotFoundException('Không tìm thấy lượt ôn.');
  if (session.status === 'in_progress') throw new ConflictException('Lượt ôn chưa được nộp.');
  return session;
}

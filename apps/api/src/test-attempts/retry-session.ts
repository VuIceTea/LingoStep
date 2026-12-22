import { ConflictException, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
const choicesSchema = z.object({ choices: z.array(z.string()) });
import type { Prisma } from '../generated/prisma/client.js';

export async function createRetrySession(
  tx: Prisma.TransactionClient, userId: string, id: string, clientRequestId: string,
) {
  const attempt = await tx.attempt.findUnique({
    where: { id, user_id: userId },
    select: {
      status: true,
      attemptSections: {
        orderBy: { testSection: { position: 'asc' } },
        select: { testSection: { select: { questionGroups: {
          orderBy: { position: 'asc' },
          select: { questions: { orderBy: { position: 'asc' }, select: { id: true } } },
        } } } },
      },
    },
  });
  if (!attempt) throw new NotFoundException('Không tìm thấy lượt thi.');
  if (attempt.status !== 'graded') throw new ConflictException('Kết quả chưa chấm xong.');
  const previous = await tx.retrySession.findUnique({
    where: { source_attempt_id_client_request_id: {
      source_attempt_id: id, client_request_id: clientRequestId,
    } },
  });
  if (previous) return formatRetry(previous);
  const answers = await tx.attemptAnswer.findMany({
    where: { attempt_id: id },
    select: { question_id: true, answer_date: true, media_id: true, is_correct: true },
  });
  const byId = new Map(answers.map(a => [a.question_id, a]));
  const questionIds = attempt.attemptSections.flatMap(s =>
    s.testSection.questionGroups.flatMap(g => g.questions.map(q => q.id)),
  ).filter(qid => {
    const a = byId.get(qid);
    return !a || (a.answer_date == null && a.media_id == null) || a.is_correct === false;
  });
  if (!questionIds.length) throw new ConflictException('Không có câu sai hoặc bỏ trống.');
  const session = await tx.retrySession.create({
    data: { source_attempt_id: id, client_request_id: clientRequestId, question_ids: questionIds },
  });
  return formatRetry(session);
}

function formatRetry(s: { id: string; source_attempt_id: string; question_ids: string[]; created_at: Date }) {
  return { id: s.id, source_attempt_id: s.source_attempt_id, question_ids: s.question_ids,
    question_count: s.question_ids.length, created_at: s.created_at };
}

export async function readRetrySession(
  tx: Prisma.TransactionClient, userId: string, sourceId: string, retryId: string,
) {
  const session = await tx.retrySession.findFirst({
    where: { id: retryId, source_attempt_id: sourceId, sourceAttempt: { user_id: userId } },
  });
  if (!session) throw new NotFoundException('Không tìm thấy lượt ôn.');
  const questions = await tx.question.findMany({
    where: { id: { in: session.question_ids } },
    select: {
      id: true, position: true, type: true, subtype: true, prompt_md: true,
      image_id: true, choice_config: true,
      questionGroup: { select: { id: true, prompt_md: true, audio_id: true } },
    },
  });
  const byId = new Map(questions.map(q => [q.id, q]));
  const ordered = session.question_ids.map(id => {
    const q = byId.get(id);
    if (!q) throw new ConflictException('Câu hỏi của lượt ôn không còn tồn tại.');
    const config = choicesSchema.safeParse(q.choice_config);
    return {
      id: q.id, position: q.position, type: q.type, subtype: q.subtype,
      prompt_md: q.prompt_md, image_id: q.image_id,
      choices: q.type === 'choice' && config.success ? config.data.choices : null,
      group: q.questionGroup,
    };
  });
  const answers = await tx.retryAnswer.findMany({
    where: { retry_session_id: retryId },
    select: { question_id: true, answer: true, saved_at: true },
  });
  return { ...formatRetry(session), status: session.status, questions: ordered, answers };
}

import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { z } from 'zod';
import type { AnswerDto } from './dto/answer.dto.js';
const choices = z.object({ choices: z.array(z.string()) });
export async function saveAnswer(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
  questionId: string,
  dto: AnswerDto,
  bumpRevision = true,
) {
  const locked = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM attempts WHERE id = ${id}::uuid AND user_id = ${userId}::uuid FOR UPDATE`;
  if (!locked.length) throw new NotFoundException('Không tìm thấy lượt thi.');
  const attempt = await tx.attempt.findUnique({
    where: { id, user_id: userId },
    select: {
      status: true,
      deadline_at: true,
      test_version_id: true,
      attemptSections: { select: { section_id: true } },
    },
  });
  if (!attempt) throw new NotFoundException('Không tìm thấy lượt thi.');
  if (
    attempt.status !== 'in_progress' ||
    (attempt.deadline_at && attempt.deadline_at.getTime() <= Date.now())
  )
    throw new ConflictException('Lượt thi đã kết thúc hoặc hết thời gian.');
  const question = await tx.question.findFirst({
    where: {
      id: questionId,
      test_version_id: attempt.test_version_id,
      section_id: { in: attempt.attemptSections.map((s) => s.section_id) },
    },
    select: {
      id: true,
      section_id: true,
      type: true,
      subtype: true,
      choice_config: true,
    },
  });
  if (!question)
    throw new NotFoundException('Không tìm thấy câu hỏi trong lượt thi.');
  if (dto.type === 'choice') {
    const config = choices.safeParse(question.choice_config);
    if (
      question.type !== 'choice' ||
      !config.success ||
      dto.indexes.some((i) => i >= config.data.choices.length) ||
      (question.subtype === 'single' && dto.indexes.length !== 1)
    )
      throw new BadRequestException('Lựa chọn không hợp lệ.');
  } else if (!['fill_blank', 'essay'].includes(question.type))
    throw new BadRequestException('Câu hỏi không nhận văn bản.');
  const now = new Date();
  const data =
    dto.type === 'choice'
      ? { type: 'choice', indexes: dto.indexes }
      : { type: 'text', text: dto.text };
  await tx.attemptAnswer.upsert({
    where: {
      attempt_id_question_id: { attempt_id: id, question_id: questionId },
    },
    create: {
      attempt_id: id,
      question_id: questionId,
      section_id: question.section_id,
      test_version_id: attempt.test_version_id,
      answer_date: data,
      awarded_points: 0,
      saved_at: now,
    },
    update: {
      answer_date: data,
      saved_at: now,
      is_correct: null,
      awarded_points: 0,
    },
  });
  if (!bumpRevision)
    return { question_id: questionId, saved_at: now, revision: 0 };
  const updated = await tx.attempt.update({
    where: { id },
    data: { revision: { increment: 1 } },
    select: { revision: true },
  });
  return { question_id: questionId, saved_at: now, revision: updated.revision };
}

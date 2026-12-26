import { ConflictException, NotFoundException } from '@nestjs/common';
import type { ReviewQuery } from './dto/review-query.dto.js';
import type { Prisma } from '../generated/prisma/client.js';

export async function reviewAttempt(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
  filter: ReviewQuery['filter'] = 'all',
) {
  const attempt = await tx.attempt.findUnique({
    where: { id, user_id: userId },
    select: {
      status: true,
      attemptSections: {
        select: {
          section_id: true,
          testSection: {
            select: {
              title: true,
              position: true,
              questionGroups: {
                orderBy: { position: 'asc' },
                select: {
                  id: true,
                  position: true,
                  audio_id: true,
                  prompt_md: true,
                  questions: {
                    orderBy: { position: 'asc' },
                    select: {
                      id: true,
                      position: true,
                      type: true,
                      subtype: true,
                      prompt_md: true,
                      image_id: true,
                      choice_config: true,
                      max_points: true,
                      answerKeys: {
                        select: { key_data: true, explanation_md: true },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!attempt) throw new NotFoundException('Không tìm thấy lượt thi.');
  if (attempt.status !== 'graded')
    throw new ConflictException('Kết quả chưa chấm xong.');
  const answers = await tx.attemptAnswer.findMany({
    where: { attempt_id: id },
    select: {
      question_id: true,
      answer_date: true,
      media_id: true,
      is_correct: true,
      awarded_points: true,
    },
  });
  const byId = new Map(answers.map((a) => [a.question_id, a]));
  const result = {
    id,
    sections: attempt.attemptSections
      .map((s) => ({
        section_id: s.section_id,
        title: s.testSection.title,
        position: s.testSection.position,
        groups: s.testSection.questionGroups.map((g) => ({
          id: g.id,
          position: g.position,
          audio_id: g.audio_id,
          prompt_md: g.prompt_md,
          questions: g.questions.map((q) => {
            const answer = byId.get(q.id);
            return {
              id: q.id,
              position: q.position,
              type: q.type,
              subtype: q.subtype,
              prompt_md: q.prompt_md,
              image_id: q.image_id,
              choices: q.choice_config,
              max_points: q.max_points.toNumber(),
              answered:
                !!answer &&
                (answer.answer_date != null || answer.media_id != null),
              answer: answer?.answer_date ?? null,
              is_correct: answer?.is_correct ?? null,
              awarded_points: answer?.awarded_points.toNumber() ?? 0,
              correct_answer: q.answerKeys[0]?.key_data ?? null,
              explanation_md: q.answerKeys[0]?.explanation_md ?? null,
            };
          }),
        })),
      }))
      .sort((a, b) => a.position - b.position),
  };
  if (filter === 'all') return result;
  const sections = result.sections
    .map((section) => ({
      ...section,
      groups: section.groups
        .map((group) => ({
          ...group,
          questions: group.questions.filter((question) => {
            const answer = byId.get(question.id);
            const unanswered =
              !answer ||
              (answer.answer_date == null && answer.media_id == null);
            return filter === 'unanswered'
              ? unanswered
              : !unanswered && question.is_correct === false;
          }),
        }))
        .filter((group) => group.questions.length > 0),
    }))
    .filter((section) => section.groups.length > 0);
  return { id, sections };
}

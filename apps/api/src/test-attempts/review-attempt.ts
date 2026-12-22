import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';

export async function reviewAttempt(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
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
                  prompt_md: true,
                  questions: {
                    orderBy: { position: 'asc' },
                    select: {
                      id: true,
                      position: true,
                      type: true,
                      subtype: true,
                      prompt_md: true,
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
      is_correct: true,
      awarded_points: true,
    },
  });
  const byId = new Map(answers.map((a) => [a.question_id, a]));
  return {
    id,
    sections: attempt.attemptSections
      .map((s) => ({
        section_id: s.section_id,
        title: s.testSection.title,
        position: s.testSection.position,
        groups: s.testSection.questionGroups.map((g) => ({
          id: g.id,
          position: g.position,
          prompt_md: g.prompt_md,
          questions: g.questions.map((q) => {
            const answer = byId.get(q.id);
            return {
              id: q.id,
              position: q.position,
              type: q.type,
              subtype: q.subtype,
              prompt_md: q.prompt_md,
              choices: q.choice_config,
              max_points: q.max_points.toNumber(),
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
}

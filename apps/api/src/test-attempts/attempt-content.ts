import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { z } from 'zod';
const choicesSchema = z.object({ choices: z.array(z.string()) });
export async function readAttemptContent(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
) {
  const attempt = await tx.attempt.findUnique({
    where: { id, user_id: userId },
    select: {
      id: true,
      status: true,
      deadline_at: true,
      revision: true,
      testVersion: {
        select: {
          title_snapshot: true,
          test_id: true,
          test: { select: { exam_type: { select: { code: true } } } },
        },
      },
      attemptSections: {
        select: {
          testSection: {
            select: {
              id: true,
              code: true,
              title: true,
              skill: true,
              position: true,
              questionGroups: {
                orderBy: { position: 'asc' },
                select: {
                  id: true,
                  position: true,
                  prompt_md: true,
                  audio_id: true,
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
  if (
    attempt.status !== 'in_progress' ||
    (attempt.deadline_at && attempt.deadline_at.getTime() <= Date.now())
  )
    throw new ConflictException('Lượt thi đã kết thúc hoặc hết thời gian.');
  return {
    id: attempt.id,
    status: attempt.status,
    revision: attempt.revision,
    deadline_at: attempt.deadline_at,
    title: attempt.testVersion.title_snapshot,
    test_id: attempt.testVersion.test_id,
    exam_code: attempt.testVersion.test?.exam_type.code,
    sections: attempt.attemptSections
      .map((s) => s.testSection)
      .sort((a, b) => a.position - b.position)
      .map((s) => ({
        ...s,
        questionGroups: s.questionGroups.map((g) => ({
          ...g,
          questions: g.questions.map((q) => {
            const parsed = choicesSchema.safeParse(q.choice_config);
            return {
              id: q.id,
              position: q.position,
              type: q.type,
              subtype: q.subtype,
              prompt_md: q.prompt_md,
              image_id: q.image_id,
              choices:
                q.type === 'choice' && parsed.success
                  ? parsed.data.choices
                  : null,
            };
          }),
        })),
      })),
  };
}

import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
export async function findAttemptMedia(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
  mediaId: string,
) {
  const attempt = await tx.attempt.findUnique({
    where: { id, user_id: userId },
    select: {
      status: true,
      deadline_at: true,
      attemptSections: {
        select: {
          testSection: {
            select: {
              questionGroups: {
                where: {
                  OR: [
                    { audio_id: mediaId },
                    { questions: { some: { image_id: mediaId } } },
                  ],
                },
                select: {
                  audio_id: true,
                  questions: {
                    where: { image_id: mediaId },
                    select: { image_id: true },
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
    attempt.status !== 'graded' &&
    (attempt.status !== 'in_progress' ||
      (attempt.deadline_at && attempt.deadline_at.getTime() <= Date.now()))
  )
    throw new ConflictException('Lượt thi đã kết thúc hoặc hết thời gian.');
  const groups = attempt.attemptSections.flatMap(
    (s) => s.testSection.questionGroups,
  );
  const audio = groups.some((g) => g.audio_id === mediaId);
  const image = groups.some((g) =>
    g.questions.some((q) => q.image_id === mediaId),
  );
  if (!audio && !image)
    throw new NotFoundException('Không tìm thấy media trong lượt thi.');
  const media = await tx.mediaAsset.findUnique({
    where: { id: mediaId },
    select: { kind: true, status: true, mime_type: true, object_key: true },
  });
  if (
    !media ||
    media.status !== 'ready' ||
    !(
      (audio &&
        media.kind === 'audio' &&
        ['audio/mpeg', 'audio/wav'].includes(media.mime_type)) ||
      (image &&
        media.kind === 'image' &&
        ['image/png', 'image/jpeg', 'image/webp'].includes(media.mime_type))
    )
  )
    throw new NotFoundException('Media chưa sẵn sàng.');
  return media.object_key;
}

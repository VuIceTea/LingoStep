import { recordActivity } from './goal-progress.js';
import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import type { FlashcardReviewDto } from './dto/flashcard-review.dto.js';
import { scheduleFlashcard } from './flashcard-schedule.js';

export async function reviewFlashcard(
  tx: Prisma.TransactionClient, userId: string, id: string, dto: FlashcardReviewDto, now = new Date(),
) {
  const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM flashcards
    WHERE id = ${id}::uuid AND user_id = ${userId}::uuid FOR UPDATE`;
  if (!locked.length) throw new NotFoundException('Không tìm thấy thẻ.');
  const previous = await tx.flashCardReview.findUnique({
    where: { flashcard_id_client_request_id: { flashcard_id: id, client_request_id: dto.clientRequestId } },
  });
  if (previous) {
    if (previous.rating !== dto.rating) throw new ConflictException('Mã yêu cầu đã dùng với mức đánh giá khác.');
    return previous;
  }
  const card = await tx.flashCard.findUnique({ where: { id }, select: { due_at: true, interval_days: true } });
  if (!card) throw new NotFoundException('Không tìm thấy thẻ.');
  if (card.due_at.getTime() > now.getTime()) throw new ConflictException('Thẻ chưa đến hạn ôn.');
  const schedule = scheduleFlashcard(dto.rating, card.interval_days, now);
  const review = await tx.flashCardReview.create({ data: {
    flashcard_id: id, client_request_id: dto.clientRequestId, rating: dto.rating,
    previous_interval_days: card.interval_days, ...schedule, reviewed_at: now,
  } });
  await tx.flashCard.update({ where: { id }, data: { ...schedule, last_reviewed_at: now, updated_at: now } });
  await recordActivity(tx, userId, id, 'review', now);
  return review;
}

export async function flashcardReviews(tx: Prisma.TransactionClient, userId: string, id: string, limit: number) {
  const card = await tx.flashCard.findFirst({ where: { id, user_id: userId }, select: { id: true } });
  if (!card) throw new NotFoundException('Không tìm thấy thẻ.');
  return tx.flashCardReview.findMany({ where: { flashcard_id: id },
    orderBy: [{ reviewed_at: 'desc' }, { id: 'desc' }], take: limit });
}

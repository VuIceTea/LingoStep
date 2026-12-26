import { NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import type {
  CreateFlashcardDto,
  UpdateFlashcardDto,
  FlashcardListQuery,
} from './dto/manage-flashcards.dto.js';

const fields = {
  id: true,
  front: true,
  back: true,
  phonetic: true,
  part_of_speech: true,
  example: true,
  source_question_id: true,
  due_at: true,
  interval_days: true,
  last_reviewed_at: true,
  created_at: true,
  updated_at: true,
} as const;

export function createFlashcard(
  db: Prisma.TransactionClient,
  userId: string,
  dto: CreateFlashcardDto,
) {
  return db.flashCard.create({
    data: {
      user_id: userId,
      ...dto,
      due_at: new Date(),
      interval_days: 0,
    },
    select: fields,
  });
}
export async function getFlashcard(
  db: Prisma.TransactionClient,
  userId: string,
  id: string,
) {
  const card = await db.flashCard.findFirst({
    where: { id, user_id: userId },
    select: fields,
  });
  if (!card) throw new NotFoundException('Không tìm thấy thẻ.');
  return card;
}
export async function listFlashcards(
  db: Prisma.TransactionClient,
  userId: string,
  query: FlashcardListQuery,
) {
  const where = { user_id: userId };
  const [items, total] = await Promise.all([
    db.flashCard.findMany({
      where,
      select: fields,
      orderBy: [{ updated_at: 'desc' }, { id: 'desc' }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    db.flashCard.count({ where }),
  ]);
  return { ...query, total, items };
}
export async function updateFlashcard(
  db: Prisma.TransactionClient,
  userId: string,
  id: string,
  dto: UpdateFlashcardDto,
) {
  const result = await db.flashCard.updateMany({
    where: { id, user_id: userId },
    data: { ...dto, updated_at: new Date() },
  });
  if (!result.count) throw new NotFoundException('Không tìm thấy thẻ.');
  return getFlashcard(db, userId, id);
}
export async function deleteFlashcard(
  db: Prisma.TransactionClient,
  userId: string,
  id: string,
) {
  const result = await db.flashCard.deleteMany({
    where: { id, user_id: userId },
  });
  if (!result.count) throw new NotFoundException('Không tìm thấy thẻ.');
}

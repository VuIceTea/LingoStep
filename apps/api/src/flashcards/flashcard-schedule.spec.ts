import { describe, expect, it, vi } from 'vitest';
import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { scheduleFlashcard } from './flashcard-schedule.js';
import { reviewFlashcard } from './review-flashcard.js';

const now = new Date('2026-12-22T00:00:00Z');
function setup() {
  const tx = {
    flashcardActivity: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'card' }]),
    flashCardReview: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn().mockResolvedValue({ id: 'review' }) },
    flashCard: { findUnique: vi.fn().mockResolvedValue({ due_at: now, interval_days: 1 }), update: vi.fn() },
  };
  return { tx, db: tx as unknown as Prisma.TransactionClient };
}
describe('flashcard scheduling', () => {
  it('schedules again in ten minutes', () => {
    expect(scheduleFlashcard('again', 12, now)).toEqual({ interval_days: 0, due_at: new Date(now.getTime() + 600000) });
  });
  it('schedules hard, good and easy in days with a maximum', () => {
    expect(scheduleFlashcard('hard', 0, now).interval_days).toBe(1);
    expect(scheduleFlashcard('good', 0, now).interval_days).toBe(1);
    expect(scheduleFlashcard('good', 1, now).interval_days).toBe(3);
    expect(scheduleFlashcard('easy', 0, now).interval_days).toBe(4);
    expect(scheduleFlashcard('easy', 365, now).interval_days).toBe(365);
  });
  it('rejects unowned cards and cards not yet due', async () => {
    const { tx, db } = setup(); const dto = { rating: 'good' as const, clientRequestId: 'req' };
    tx.$queryRaw.mockResolvedValueOnce([]);
    await expect(reviewFlashcard(db, 'other', 'card', dto, now)).rejects.toThrow(NotFoundException);
    tx.flashCard.findUnique.mockResolvedValueOnce({ due_at: new Date(now.getTime() + 1), interval_days: 1 });
    await expect(reviewFlashcard(db, 'u', 'card', dto, now)).rejects.toThrow(ConflictException);
    expect(tx.flashCardReview.create).not.toHaveBeenCalled();
  });
  it('stores the review and updates the card together', async () => {
    const { tx, db } = setup();
    await reviewFlashcard(db, 'u', 'card', { rating: 'good', clientRequestId: 'req' }, now);
    expect(tx.flashCardReview.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      previous_interval_days: 1, interval_days: 3, rating: 'good',
    }) }));
    expect(tx.flashCard.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ interval_days: 3 }) }));
  });
  it('replays a request once and rejects reuse with a different rating', async () => {
    const { tx, db } = setup(); const prior = { id: 'r', rating: 'good' };
    tx.flashCardReview.findUnique.mockResolvedValue(prior);
    expect(await reviewFlashcard(db, 'u', 'card', { rating: 'good', clientRequestId: 'req' }, now)).toEqual(prior);
    await expect(reviewFlashcard(db, 'u', 'card', { rating: 'easy', clientRequestId: 'req' }, now)).rejects.toThrow(ConflictException);
    expect(tx.flashCardReview.create).not.toHaveBeenCalled();
  });
});

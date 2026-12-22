import { describe, expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { retryTrend } from './retry-trend.js';
import { retryProgressQuerySchema } from './dto/retry-progress-query.dto.js';

function score(percentage: number) {
  return { total: 4, correct: percentage / 25, incorrect: 4 - percentage / 25,
    unanswered: 0, awarded_points: percentage / 10, max_points: 10, percentage };
}
function setup() {
  const tx = {
    attempt: { findUnique: vi.fn().mockResolvedValue({ id: 's' }) },
    retrySession: {
      groupBy: vi.fn().mockResolvedValue([
        { status: 'graded', _count: { _all: 2 } },
        { status: 'pending_review', _count: { _all: 1 } },
        { status: 'in_progress', _count: { _all: 1 } },
      ]),
      findMany: vi.fn().mockResolvedValue([
        { id: 'new', submitted_at: new Date('2026-12-02'), result: score(75) },
        { id: 'old', submitted_at: new Date('2026-12-01'), result: score(50) },
      ]),
    },
  };
  return { tx, db: tx as unknown as Prisma.TransactionClient };
}
describe('retry trend', () => {
  it('checks source ownership before reading statistics', async () => {
    const { tx, db } = setup(); tx.attempt.findUnique.mockResolvedValueOnce(null);
    await expect(retryTrend(db, 'other', 's', 20)).rejects.toThrow(NotFoundException);
    expect(tx.retrySession.findMany).not.toHaveBeenCalled();
  });
  it('compares graded sessions chronologically and excludes pending sessions', async () => {
    const { tx, db } = setup();
    const out = await retryTrend(db, 'u', 's', 20);
    expect(out).toMatchObject({
      totals: { all: 4, graded: 2, pending_review: 1, in_progress: 1 },
      first_percentage: 50, latest_percentage: 75, change_percentage_points: 25,
      best_percentage: 75, average_percentage: 62.5,
    });
    expect(out.timeline.map(s => s.retry_id)).toEqual(['old', 'new']);
    expect(tx.retrySession.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { source_attempt_id: 's', status: 'graded', submitted_at: { not: null } }, take: 20,
    }));
  });
  it('returns null comparisons without enough valid results', async () => {
    const { tx, db } = setup();
    tx.retrySession.findMany.mockResolvedValueOnce([
      { id: 'bad', submitted_at: new Date(), result: null },
      { id: 'one', submitted_at: new Date(), result: score(50) },
    ]);
    const out = await retryTrend(db, 'u', 's', 2);
    expect(out).toMatchObject({ graded_in_window: 1, invalid_results_in_window: 1, change_percentage_points: null, best_percentage: 50 });
    tx.retrySession.findMany.mockResolvedValueOnce([]);
    expect(await retryTrend(db, 'u', 's', 2)).toMatchObject({ first_percentage: null, latest_percentage: null, average_percentage: null });
  });
  it('bounds the query limit', () => {
    expect(retryProgressQuerySchema.parse({})).toEqual({ limit: 20 });
    expect(retryProgressQuerySchema.parse({ limit: '100' })).toEqual({ limit: 100 });
    expect(retryProgressQuerySchema.safeParse({ limit: '101' }).success).toBe(false);
  });
});

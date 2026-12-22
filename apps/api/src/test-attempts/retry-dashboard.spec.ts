import { describe, expect, it, vi } from 'vitest';
import type { Prisma } from '../generated/prisma/client.js';
import { retryDashboard } from './retry-dashboard.js';
import { retryDashboardSchema } from './dto/retry-dashboard.dto.js';

const exam = { id: 'e', code: 'IELTS', name: 'IELTS' };
const now = new Date('2026-12-22T12:00:00Z');
function session(id: string, percentage: number, date: string) {
  return { id, submitted_at: new Date(date), result: { percentage },
    sourceAttempt: { testVersion: { test: { exam_type: exam } } } };
}
function setup() {
  const tx = { retrySession: {
    groupBy: vi.fn().mockResolvedValue([{ status: 'graded', _count: { _all: 2 } },
      { status: 'pending_review', _count: { _all: 1 } }]),
    findMany: vi.fn().mockResolvedValue([
      session('b', 80, '2026-12-22T01:00:00Z'), session('a', 50, '2026-12-21T23:00:00Z'),
    ]),
  } };
  return { tx, db: tx as unknown as Prisma.TransactionClient };
}
describe('retry dashboard', () => {
  it('summarizes graded sessions by exam and UTC day', async () => {
    const { db, tx } = setup();
    const out = await retryDashboard(db, 'u', { days: 7 }, now);
    expect(out.totals).toEqual({ all: 3, graded: 2, pending_review: 1, in_progress: 0 });
    expect(out.scores).toEqual({ count: 2, average_percentage: 65, best_percentage: 80 });
    expect(out.by_exam_type).toEqual([{ exam_type: exam, ...out.scores }]);
    expect(out.daily.map(d => d.date)).toEqual(['2026-12-21', '2026-12-22']);
    expect(tx.retrySession.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ sourceAttempt: { user_id: 'u' }, status: 'graded' }), take: 500,
    }));
  });
  it('scopes queries by student, exam and date', async () => {
    const { db, tx } = setup();
    await retryDashboard(db, 'u', { days: 1, examTypeId: 'exam' }, now);
    expect(tx.retrySession.groupBy).toHaveBeenCalledWith(expect.objectContaining({
      where: { sourceAttempt: { user_id: 'u', testVersion: { test: { exam_type_id: 'exam' } } },
        created_at: { gte: new Date('2026-12-21T12:00:00Z'), lte: now } },
    }));
  });
  it('handles missing scores and reports truncated samples', async () => {
    const { db, tx } = setup();
    tx.retrySession.groupBy.mockResolvedValueOnce([{ status: 'graded', _count: { _all: 501 } }]);
    tx.retrySession.findMany.mockResolvedValueOnce([{ ...session('x', 10, '2026-12-22'), result: null }]);
    const out = await retryDashboard(db, 'u', { days: 30 }, now);
    expect(out.score_sample_truncated).toBe(true);
    expect(out.invalid_results_in_sample).toBe(1);
    expect(out.scores.average_percentage).toBeNull();
  });
  it('validates date window and exam id', () => {
    expect(retryDashboardSchema.parse({})).toEqual({ days: 30 });
    expect(retryDashboardSchema.safeParse({ days: 366 }).success).toBe(false);
    expect(retryDashboardSchema.safeParse({ examTypeId: 'invalid' }).success).toBe(false);
  });
});

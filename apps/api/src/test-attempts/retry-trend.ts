import { NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';

const scoreSchema = z.object({
  total: z.number().int().nonnegative(),
  correct: z.number().int().nonnegative(),
  incorrect: z.number().int().nonnegative(),
  unanswered: z.number().int().nonnegative(),
  awarded_points: z.number().finite().nonnegative(),
  max_points: z.number().finite().positive(),
  percentage: z.number().finite().min(0).max(100),
});
const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

// Compare only completed, graded sessions from the same source attempt.
export async function retryTrend(tx: Prisma.TransactionClient, userId: string, sourceId: string, limit: number) {
  const source = await tx.attempt.findUnique({
    where: { id: sourceId, user_id: userId }, select: { id: true },
  });
  if (!source) throw new NotFoundException('Không tìm thấy lượt thi.');
  const [counts, recent] = await Promise.all([
    tx.retrySession.groupBy({ by: ['status'], where: { source_attempt_id: sourceId }, _count: { _all: true } }),
    tx.retrySession.findMany({
      where: { source_attempt_id: sourceId, status: 'graded', submitted_at: { not: null } },
      orderBy: [{ submitted_at: 'desc' }, { id: 'desc' }], take: limit,
      select: { id: true, submitted_at: true, result: true },
    }),
  ]);
  const totals = { all: 0, in_progress: 0, pending_review: 0, graded: 0 };
  for (const c of counts) {
    totals.all += c._count._all;
    if (c.status === 'in_progress' || c.status === 'pending_review' || c.status === 'graded')
      totals[c.status] += c._count._all;
  }
  let invalid = 0;
  const timeline = [...recent].reverse().flatMap(s => {
    const parsed = scoreSchema.safeParse(s.result);
    if (!parsed.success || !s.submitted_at) { invalid++; return []; }
    return [{ retry_id: s.id, submitted_at: s.submitted_at, ...parsed.data }];
  });
  const first = timeline[0]?.percentage ?? null;
  const latest = timeline.at(-1)?.percentage ?? null;
  const scores = timeline.map(s => s.percentage);
  return {
    source_attempt_id: sourceId, totals, window_limit: limit, invalid_results_in_window: invalid,
    graded_in_window: timeline.length,
    first_percentage: first, latest_percentage: latest,
    change_percentage_points: timeline.length >= 2 && first !== null && latest !== null ? round(latest - first) : null,
    best_percentage: scores.length ? Math.max(...scores) : null,
    average_percentage: scores.length ? round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    timeline,
  };
}

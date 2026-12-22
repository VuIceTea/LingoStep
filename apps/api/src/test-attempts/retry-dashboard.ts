import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';
import type { RetryDashboardQuery } from './dto/retry-dashboard.dto.js';

const scoreSchema = z.object({ percentage: z.number().finite().min(0).max(100) });
const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
type Scores = { count: number; sum: number; best: number };
function add(s: Scores, n: number) { s.count++; s.sum += n; s.best = Math.max(s.best, n); }
function summarize(s: Scores) {
  return { count: s.count, average_percentage: s.count ? round(s.sum / s.count) : null,
    best_percentage: s.count ? s.best : null };
}

export async function retryDashboard(tx: Prisma.TransactionClient, userId: string, query: RetryDashboardQuery, now = new Date()) {
  const since = new Date(now.getTime() - query.days * 86400000);
  const sourceAttempt = { user_id: userId, ...(query.examTypeId && {
    testVersion: { test: { exam_type_id: query.examTypeId } },
  }) };
  const where = { sourceAttempt, created_at: { gte: since, lte: now } };
  const [counts, sessions] = await Promise.all([
    tx.retrySession.groupBy({ by: ['status'], where, _count: { _all: true } }),
    tx.retrySession.findMany({
      where: { ...where, status: 'graded', submitted_at: { not: null } },
      orderBy: [{ submitted_at: 'desc' }, { id: 'desc' }], take: 500,
      select: { submitted_at: true, result: true, sourceAttempt: { select: {
        testVersion: { select: { test: { select: { exam_type: { select: { id: true, code: true, name: true } } } } } },
      } } },
    }),
  ]);
  const totals = { all: 0, in_progress: 0, pending_review: 0, graded: 0 };
  for (const c of counts) {
    totals.all += c._count._all;
    if (c.status === 'in_progress' || c.status === 'pending_review' || c.status === 'graded') totals[c.status] += c._count._all;
  }
  const overall: Scores = { count: 0, sum: 0, best: 0 };
  const exams = new Map<string, { exam: { id: string; code: string; name: string }; scores: Scores }>();
  const days = new Map<string, Scores>();
  let invalid = 0;
  for (const s of sessions) {
    const parsed = scoreSchema.safeParse(s.result);
    if (!parsed.success || !s.submitted_at) { invalid++; continue; }
    const pct = parsed.data.percentage;
    add(overall, pct);
    const exam = s.sourceAttempt.testVersion.test.exam_type;
    let e = exams.get(exam.id);
    if (!e) { e = { exam, scores: { count: 0, sum: 0, best: 0 } }; exams.set(exam.id, e); }
    add(e.scores, pct);
    const day = s.submitted_at.toISOString().slice(0, 10);
    let d = days.get(day);
    if (!d) { d = { count: 0, sum: 0, best: 0 }; days.set(day, d); }
    add(d, pct);
  }
  return {
    since, until: now, totals, score_sample_limit: 500, score_sample_truncated: totals.graded > sessions.length,
    invalid_results_in_sample: invalid, scores: summarize(overall),
    by_exam_type: [...exams.values()].sort((a,b) => a.exam.code.localeCompare(b.exam.code))
      .map(e => ({ exam_type: e.exam, ...summarize(e.scores) })),
    daily: [...days.entries()].sort(([a],[b]) => a.localeCompare(b))
      .map(([date, s]) => ({ date, ...summarize(s) })),
  };
}

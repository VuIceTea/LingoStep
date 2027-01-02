import { it, expect } from 'vitest';
import { AdminDashboardService, period } from './admin-dashboard.service.js';
import { dashboardQuery } from './dto/dashboard.dto.js';
it.each([7, 30, 90])(
  'creates adjacent %i-day periods in Vietnam time',
  (days) => {
    const { from, until, previous } = period(
      days,
      new Date('2026-12-31T17:00:00Z'),
    );
    expect(until.toISOString()).toBe('2027-01-01T17:00:00.000Z');
    expect(+from - +previous).toBe(days * 86400000);
    expect(+until - +from).toBe(days * 86400000);
  },
);
it('limits dashboard ranges', () => {
  expect(dashboardQuery.parse({}).days).toBe('7');
  expect(dashboardQuery.safeParse({ days: '999' }).success).toBe(false);
});

it.each([
  [false, 1],
  [true, 2],
] as const)('limits navigation queries (search=%s)', async (search, count) => {
  const db = {
    chatReport: { count: vi.fn(async () => 3) },
    $queryRaw: vi.fn(async () => []),
  };
  const service = new AdminDashboardService(db as never);
  expect(
    await service.navigation(7, ['report.read', 'course.read'], search),
  ).toEqual({ pending: 3, events: [], top: [] });
  expect(db.$queryRaw).toHaveBeenCalledTimes(count);
  expect(db.chatReport.count).toHaveBeenCalledTimes(1);
});

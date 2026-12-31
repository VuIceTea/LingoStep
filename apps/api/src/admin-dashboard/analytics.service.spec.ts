import { it, expect, vi } from 'vitest';
import { AnalyticsService, calendar } from './analytics.service.js';
import ExcelJS from 'exceljs';
it('groups by Vietnamese calendar across years', () => {
  expect(calendar('12m', new Date('2026-12-31T17:00:00Z')).starts[0]).toBe(
    '2026-02-01',
  );
  expect(calendar('30', new Date('2026-12-31T17:00:00Z')).previous).toBe(
    '2026-11-03',
  );
});
it('separates previous totals and exports filtered course data', async () => {
  const { starts, previous } = calendar('30');
  const row = { lessons: 1, tests: 2, revenue: 300000, enrolled: 2 };
  const db = {
    $queryRaw: vi.fn(),
    $transaction: async () => [
      [previous, starts[0], starts[9]].map((day) => ({ ...row, day })),
      [
        { ...row, title: 'IELTS', completed: 1 },
        { ...row, title: 'Other', completed: 1 },
      ],
    ],
  };
  const s = new AnalyticsService(db as never),
    q = { period: '30' as const, q: 'ielts' };
  const d = await s.report(q);
  expect(d.current.revenue).toBe(600000);
  expect(d.prior).toEqual(row);
  expect(d.series[1].lessons).toBe(0);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load((await s.excel(q)) as never);
  expect(book.worksheets[2].rowCount).toBe(2);
  expect(book.worksheets[2].getCell('D2').value).toBe(0.5);
});

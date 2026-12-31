import { expect, it, vi } from 'vitest';
import { OrdersService } from './orders.service.js';
import { orderQuery } from './dto/orders.dto.js';
import { VnpayService } from '../enrollments/vnpay.service.js';
import ExcelJS from 'exceljs';
it.each(['real', 'sandbox'])(
  'filters orders, totals and Excel for %s',
  async (source) => {
    const created_at = new Date(),
      method = source === 'sandbox' ? 'vnpay_test' : 'bank';
    const findMany = vi.fn(async () => [
      {
        id: 'id',
        created_at,
        method,
        user: { email: 'sample@example.com', display_name: 'A' },
        title: 'Course',
        amount: 150000,
        status: 'paid',
        transactions: [
          { kind: 'paid', created_at, amount: 150000, reference: 'REF' },
        ],
      },
    ]);
    const s = new OrdersService({
      courseOrder: { findMany },
      course: { findMany: async () => [] },
    } as never);
    const q = orderQuery.parse({ source });
    const r = await s.report(q);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          method: source === 'sandbox' ? 'vnpay_test' : { not: 'vnpay_test' },
        }),
      }),
    );
    expect(r.stats.paid).toBe(150000);
    expect(r.total).toBe(1);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load((await s.excel(q)) as never);
    expect(book.worksheets[0].getCell('I2').value).toBe(150000);
  },
);
it('scopes history and detail to the current user and marks expired VNPay orders', async () => {
  const findMany = vi
    .fn()
    .mockResolvedValueOnce([
      {
        created_at: new Date(0),
        course_id: 'c',
        status: 'pending',
        method: 'vnpay_test',
      },
    ])
    .mockResolvedValueOnce([]);
  const s = new VnpayService({
    courseOrder: { findMany },
    enrollment: { findMany: async () => [] },
  } as never);
  expect((await s.history('owner'))[0]).toMatchObject({
    status: 'expired',
    hasAccess: false,
  });
  expect(findMany.mock.calls[0][0].where).toEqual({ user_id: 'owner' });
  await expect(s.status('other', 'id')).rejects.toThrow();
  expect(findMany.mock.calls[1][0].where).toEqual({
    user_id: 'other',
    id: 'id',
  });
});

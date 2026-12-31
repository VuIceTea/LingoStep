import { expect, it, vi } from 'vitest';
import { voucherSchema } from '../admin-dashboard/dto/voucher.dto.js';
import { VnpayService } from './vnpay.service.js';
const courseId = 'a12cb802-4dbc-4b8a-bd2c-ccf0bdcf80e5';
const input = {
  courseId,
  code: 'SALE20',
  percent: true,
  value: 20,
  cap: 50000,
  minimum: 100000,
  quota: 10,
  perUser: 1,
  start: '2022-01-01T00:00:00.000Z',
  end: '2099-01-01T00:00:00.000Z',
  paused: false,
};
it.each([
  { value: 101 },
  { quota: 0 },
  { perUser: 11 },
  { end: input.start },
  { code: 'A B' },
])('rejects invalid voucher %o', (patch) => {
  expect(voucherSchema.safeParse({ ...input, ...patch }).success).toBe(false);
});
function quote(patch: Record<string, unknown>, total = 0, mine = 0) {
  const tx = {
    course: { findFirst: async () => ({ id:courseId, price: 150000 }) },
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'id' }]),
    voucher: {
      findUnique: async () => ({
        ...input,
        id: 'id',
        start: new Date(input.start),
        end: new Date(input.end),
        ...patch,
      }),
    },
    courseOrder: {
      findFirst: vi.fn(),
      count: vi.fn().mockResolvedValueOnce(total).mockResolvedValueOnce(mine),
    },
  };
  const service = new VnpayService({
    $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
  } as never);
  return service.quote('user', { courseId, code: input.code, amount: 1 });
}
it('uses database price and caps percentage discounts', async () => {
  expect(await quote({ cap: 20000 })).toMatchObject({
    amount: 130000,
    discount: 20000,
  });
});
it('supports fixed discounts', async () => {
  expect(await quote({ percent: false, value: 25000, cap: 0 })).toMatchObject({
    amount: 125000,
  });
});
it.each([
  { paused: true },
  { start: new Date('2098-01-01') },
  { end: new Date('2020-01-01') },
  { minimum: 160000 },
  { courseId: 'other' },
  { percent: false, value: 149000 },
])('rejects ineligible voucher %o', async (patch) => {
  expect(await quote(patch)).toHaveProperty('error');
});
it('checks both quotas', async () => {
  expect(await quote({}, 10)).toHaveProperty('error');
  expect(await quote({}, 1, 1)).toHaveProperty('error');
});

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
    course: { findFirst: async () => ({ id: courseId, price: 150000 }) },
    voucher: {
      findMany: async ({ where }: any) => {
        const r = {
          ...input,
          id: 'id',
          kind: 'voucher',
          start: new Date(input.start),
          end: new Date(input.end),
          ...patch,
        };
        return r.paused ||
          r.courseId !== courseId ||
          r.start > where.start.lte ||
          r.end <= where.end.gt ||
          r.minimum > where.minimum.lte
          ? []
          : [r];
      },
    },
    courseOrder: {
      findFirst: vi.fn(),
      groupBy: async ({ where }: any) => [
        { voucherId: 'id', _count: where.user_id ? mine : total },
      ],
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

it.each([
  [10, 0, 'Giờ vàng', 105000],
  [40, 0, 'SALE20', 100000],
  [10, 10, 'Ưu đãi tháng', 120000],
] as const)(
  'selects one best eligible discount with voucher %i and flash usage %i',
  async (value, used, winner, amount) => {
    const offers = [
      { kind: 'voucher', code: 'SALE20', value },
      { kind: 'flash', code: 'Giờ vàng', value: 30 },
      { kind: 'sale', code: 'Ưu đãi tháng', value: 20 },
    ];
    const tx = {
      course: { findFirst: async () => ({ price: 150000, id: courseId }) },
      voucher: {
        findMany: async () =>
          offers.map((o) => ({
            ...input,
            ...o,
            id: o.code,
            end: new Date(input.end),
          })),
      },
      courseOrder: {
        findFirst: vi.fn(),
        groupBy: async () => [{ voucherId: 'Giờ vàng', _count: used }],
      },
    };
    const s = new VnpayService({
      $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
    } as never);
    expect(
      await s.quote('user', { courseId, code: 'SALE20', amount: 150000 }),
    ).toMatchObject({ voucherCode: winner, amount });
  },
);
it('accepts Vietnamese promotion names and rejects unknown kinds', () => {
  expect(
    voucherSchema.parse({ ...input, kind: 'flash', code: 'Giờ vàng TOEIC' })
      .code,
  ).toBe('Giờ vàng TOEIC');
  expect(voucherSchema.safeParse({ ...input, kind: 'other' }).success).toBe(
    false,
  );
});

it('shows the best automatic price and falls back when the last flash seat is held', async () => {
  const base = { ...input, id: 'sale', kind: 'sale', end: new Date(input.end) };
  let reserved = 0;
  const db = {
    voucher: {
      findMany: async () => [
        base,
        { ...base, id: 'flash', kind: 'flash', value: 30, quota: 2 },
      ],
    },
    courseOrder: {
      groupBy: async () => [{ voucherId: 'flash', _count: reserved }],
    },
    course: {
      findMany: async () => [
        { id: courseId, price: 150000 },
        { id: 'unrelated', price: 150000 },
      ],
    },
    enrollment: { findMany: async () => [{ course_id: courseId }] },
  };
  const service = new VnpayService(db as never);
  expect((await service.offers()).items).toMatchObject([
    { kind: 'flash', remaining: 2, amount: 105000 },
  ]);
  reserved = 2;
  expect((await service.offers()).items).toMatchObject([
    { kind: 'sale', remaining: 10, amount: 120000 },
  ]);
  expect((await service.offers('enrolled')).items).toEqual([]);
});

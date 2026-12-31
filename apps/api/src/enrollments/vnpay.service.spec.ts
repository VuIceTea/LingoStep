import { it, expect, vi, beforeEach, afterEach } from 'vitest';
import { sign, VnpayService } from './vnpay.service.js';
import { EnrollmentsService } from './enrollments.service.js';
beforeEach(() => {
  vi.stubEnv('VNPAY_TMN_CODE', 'TEST0001');
  vi.stubEnv('VNPAY_HASH_SECRET', 'test');
  vi.stubEnv('VNPAY_RETURN_URL', 'http://localhost:3001/payments/vnpay');
});
afterEach(() => {
  vi.unstubAllEnvs();
});
const params = {
  vnp_TmnCode: 'TEST0001',
  vnp_TxnRef: 'a'.repeat(32),
  vnp_TransactionNo: '101',
  vnp_ResponseCode: '00',
  vnp_TransactionStatus: '00',
  vnp_Amount: '500000',
};
function signed(q = params) {
  return { ...q, vnp_SecureHash: sign(q, 'test').hash };
}
function setup() {
  const tx = {
    courseOrder: {
      findFirst: vi.fn().mockResolvedValue({ amount: 5000 }),
      updateMany: vi
        .fn()
        .mockResolvedValueOnce({ count: 1 })
        .mockResolvedValue({ count: 0 }),
    },
    orderTransaction: { create: vi.fn() },
    enrollment: { findUnique: vi.fn(), create: vi.fn() },
  };
  const db = { $transaction: vi.fn((fn) => fn(tx)) };
  return { tx, db, s: new VnpayService(db as never) };
}
it('rejects tampering before database access', async () => {
  const { s, db } = setup();
  expect((await s.notify({ ...signed(), vnp_Amount: '1' })).RspCode).toBe('97');
  expect(db.$transaction).not.toHaveBeenCalled();
});
it('checks signed amount', async () => {
  const { s } = setup();
  expect((await s.notify(signed({ ...params, vnp_Amount: '1' }))).RspCode).toBe(
    '04',
  );
});
it('records IPN only once', async () => {
  const { s, tx } = setup();
  expect((await s.notify(signed())).RspCode).toBe('00');
  expect((await s.notify(signed())).RspCode).toBe('02');
  expect(tx.enrollment.create).toHaveBeenCalledTimes(1);
});
it('does not enroll on failure', async () => {
  const { s, tx } = setup();
  await s.notify(signed({ ...params, vnp_TransactionStatus: '02' }));
  expect(tx.enrollment.create).not.toHaveBeenCalled();
});
it('blocks direct paid enrollment', async () => {
  const s = new EnrollmentsService({
    $transaction: (fn: Function) =>
      fn({ course: { findUnique: async () => ({ price: 10000 }) } }),
  } as never);
  await expect(s.enroll('a', 'b')).rejects.toThrow('thanh toán');
});
it('disables sandbox in production', async () => {
  vi.stubEnv('NODE_ENV', 'production');
  const { s } = setup();
  await expect(
    s.start('u', { courseId: 'id', amount: 5000 }, '127.0.0.1'),
  ).rejects.toThrow('Sandbox');
});

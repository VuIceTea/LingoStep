import { z } from 'zod';
const method = z.enum(['bank', 'momo', 'vnpay']);
const reference = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9][A-Za-z0-9_./:-]{2,79}$/)
  .toUpperCase();
const amount = z.number().int().positive().max(2147483647);
const reason = z.string().trim().min(1).max(400);
const id = z.uuid();
export const orderAction = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('create'),
    id,
    email: z.email(),
    course: z.uuid(),
    method,
    amount,
  }),
  z.strictObject({ kind: z.literal('paid'), id, reference, amount }),
  z.strictObject({ kind: z.literal('failed'), id, reference, reason }),
  z.strictObject({
    kind: z.literal('refund'),
    id,
    reference,
    reason,
    amount,
    remaining: amount,
  }),
]);
export const orderQuery = z.strictObject({
  source: z.enum(['real', 'sandbox']).default('real'),
  days: z.enum(['7', '30', '90']).default('30'),
  tab: z.enum(['orders', 'transactions', 'refunds']).default('orders'),
  method: method.or(z.literal('vnpay_test')).optional(),
  status: z
    .enum(['pending', 'paid', 'failed', 'partial', 'refunded'])
    .optional(),
  q: z.string().trim().max(200).default(''),
  page: z.coerce.number().int().min(1).max(100000).default(1),
});
export type Action = z.infer<typeof orderAction>;
export type QueryInput = z.infer<typeof orderQuery>;

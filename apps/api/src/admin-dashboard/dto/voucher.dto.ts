import { z } from 'zod';
const positive = z.number().int().min(1).max(999999999);
export const voucherSchema = z
  .strictObject({
    id: z.uuid().optional(),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_]{3,24}$/),
    courseId: z.uuid().nullable(),
    percent: z.boolean(),
    value: positive,
    cap: positive.or(z.literal(0)),
    minimum: positive.or(z.literal(0)),
    quota: positive,
    perUser: positive,
    start: z.iso.datetime(),
    end: z.iso.datetime(),
    paused: z.boolean(),
  })
  .refine(
    (x) =>
      Date.parse(x.end) > Date.parse(x.start) &&
      x.perUser <= x.quota &&
      (x.percent ? x.value <= 100 && x.cap > 0 : x.cap === 0),
  );
export type VoucherInput = z.infer<typeof voucherSchema>;

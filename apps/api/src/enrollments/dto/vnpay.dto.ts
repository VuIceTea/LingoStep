import { z } from 'zod';
export const checkout = z.strictObject({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_]{3,24}$/)
    .optional(),
  courseId: z.uuid(),
  amount: z.number().int().positive(),
});
export type Checkout = z.infer<typeof checkout>;

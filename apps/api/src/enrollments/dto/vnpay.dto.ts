import { z } from 'zod';
export const checkout = z.strictObject({
  courseId: z.uuid(),
  amount: z.number().int().positive(),
});
export type Checkout = z.infer<typeof checkout>;

import { z } from 'zod';

export const verifyEmailSchema = z.strictObject({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});
export type VerifyEmailDto = z.infer<typeof verifyEmailSchema>;

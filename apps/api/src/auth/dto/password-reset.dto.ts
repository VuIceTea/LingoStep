import { z } from 'zod';
import { registerSchema } from './register.dto.js';
export const forgotSchema = registerSchema.pick({ email: true });
export const resetSchema = registerSchema
  .pick({ password: true })
  .extend({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });
export type ForgotDto = z.infer<typeof forgotSchema>;
export type ResetDto = z.infer<typeof resetSchema>;

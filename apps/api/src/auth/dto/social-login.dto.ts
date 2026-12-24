import { z } from 'zod';
export const providerSchema = z.enum(['google', 'facebook']);
export const exchangeSchema = z.strictObject({
  provider: providerSchema,
  code: z.string().min(1).max(4096),
  verifier: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});
export type ExchangeDto = z.infer<typeof exchangeSchema>;
export type Provider = z.infer<typeof providerSchema>;

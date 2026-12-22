import { z } from 'zod';
export const retryProgressQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(2).max(100).default(20),
});
export type RetryProgressQuery = z.infer<typeof retryProgressQuerySchema>;

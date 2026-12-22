import { z } from 'zod';
export const reviewQuerySchema = z.strictObject({
  filter: z.enum(['all', 'incorrect', 'unanswered']).default('all'),
});
export type ReviewQuery = z.infer<typeof reviewQuerySchema>;

import { z } from 'zod';
export const retryReviewSchema = z.strictObject({
  awardedPoints: z.number().finite().nonnegative().max(999999.99).multipleOf(0.01),
  feedback: z.string().trim().min(1).max(10000),
});
export type RetryReviewDto = z.infer<typeof retryReviewSchema>;

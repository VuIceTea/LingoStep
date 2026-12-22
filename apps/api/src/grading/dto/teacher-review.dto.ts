import { z } from 'zod';
const score = z.number().finite().nonnegative().max(999999.99).multipleOf(0.01);
export const reviewSchema = z.strictObject({
  sectionScore: score,
  feedback: z.string().trim().min(1).max(10000),
  criterionScores: z.record(z.string().min(1).max(100), score).default({}),
});
export type ReviewDto = z.infer<typeof reviewSchema>;

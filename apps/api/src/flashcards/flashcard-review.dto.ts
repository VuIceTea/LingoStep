import { z } from 'zod';
export const flashcardReviewSchema = z.strictObject({
  rating: z.enum(['again', 'hard', 'good', 'easy']),
  clientRequestId: z.uuid(),
});
export type FlashcardReviewDto = z.infer<typeof flashcardReviewSchema>;
export type FlashcardRating = FlashcardReviewDto['rating'];

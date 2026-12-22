import { z } from 'zod';
export const flashcardStatsQuerySchema = z.strictObject({
  days: z.coerce.number().int().min(1).max(365).default(30),
});
export type FlashcardStatsQuery = z.infer<typeof flashcardStatsQuerySchema>;

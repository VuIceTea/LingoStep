import { z } from 'zod';

export const flashcardDueQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type FlashcardDueQuery = z.infer<typeof flashcardDueQuerySchema>;

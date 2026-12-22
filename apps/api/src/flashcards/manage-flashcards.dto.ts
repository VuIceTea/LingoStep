import { z } from 'zod';
const front = z.string().trim().min(1).max(10000);
const back = z.string().trim().min(1).max(10000);
export const createFlashcardSchema = z.strictObject({ front, back });
export const updateFlashcardSchema = z.strictObject({ front: front.optional(), back: back.optional() })
  .refine(v => v.front !== undefined || v.back !== undefined, 'Cần ít nhất một trường.');
export const flashcardListSchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type CreateFlashcardDto = z.infer<typeof createFlashcardSchema>;
export type UpdateFlashcardDto = z.infer<typeof updateFlashcardSchema>;
export type FlashcardListQuery = z.infer<typeof flashcardListSchema>;

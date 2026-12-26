import { z } from 'zod';
const front = z.string().trim().min(1).max(10000);
const back = z.string().trim().min(1).max(10000);
export const createFlashcardSchema = z.strictObject({
  front,
  back,
  phonetic: z.string().trim().max(150).nullish(),
  part_of_speech: z.string().trim().max(80).nullish(),
  example: z.string().trim().max(1000).nullish(),
});
export const updateFlashcardSchema = createFlashcardSchema
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Cần ít nhất một trường.');
export const flashcardListSchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type CreateFlashcardDto = z.infer<typeof createFlashcardSchema>;
export type UpdateFlashcardDto = z.infer<typeof updateFlashcardSchema>;
export type FlashcardListQuery = z.infer<typeof flashcardListSchema>;

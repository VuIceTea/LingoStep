import { createFlashcardSchema } from './manage-flashcards.dto.js';
import { z } from 'zod';
const name = z.string().trim().min(1).max(150);
const description = z.string().trim().max(2000).nullable();
export const createDeckSchema = z.strictObject({
  name,
  description: description.optional(),
  topic: z.string().trim().min(1).max(60).optional(),
  firstCard: createFlashcardSchema.optional(),
});
export const updateDeckSchema = z
  .strictObject({
    name: name.optional(),
    description: description.optional(),
    saved: z.boolean().optional(),
  })
  .refine(
    (v) =>
      v.name !== undefined ||
      v.description !== undefined ||
      v.saved !== undefined,
    'Cần ít nhất một trường.',
  );
export const moveCardSchema = z.strictObject({ deckId: z.uuid().nullable() });
export const deckListSchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export const deckDueSchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type CreateDeckDto = z.infer<typeof createDeckSchema>;
export type UpdateDeckDto = z.infer<typeof updateDeckSchema>;
export type MoveCardDto = z.infer<typeof moveCardSchema>;
export type DeckListQuery = z.infer<typeof deckListSchema>;

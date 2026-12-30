import { z } from 'zod';
const text = z.string().trim().min(1);
const media = z.uuid().nullable();
export const word = z.strictObject({
  front: text.max(180),
  back: text.max(500),
  phonetic: text.max(150),
  part_of_speech: text.max(80),
  example: z.string().trim().max(2000),
  image_id: media,
  audio_id: media,
});
const deck = z.strictObject({
  name: text.max(150),
  category: z.enum(['TOEIC', 'IELTS', 'Giao tiếp']),
  published: z.boolean(),
  cover_id: media,
});
const existing = { deckId: z.uuid(), revision: z.number().int().positive() };
export const mutation = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('create'), deck }),
  z.strictObject({ ...existing, action: z.literal('update'), deck }),
  z.strictObject({
    ...existing,
    action: z.literal('word'),
    word,
    id: z.uuid().optional(),
  }),
  z.strictObject({ ...existing, action: z.literal('remove'), id: z.uuid() }),
]);
export type Mutation = z.infer<typeof mutation>;
export const columns = [
  'Từ tiếng Anh',
  'Phiên âm IPA',
  'Nghĩa tiếng Việt',
  'Loại từ',
  'Ví dụ',
];
export const normalized = (s: string) =>
  s.trim().normalize('NFC').toLowerCase().replace(/\s+/g, ' ');
export const exportFilter = z.strictObject({
  id: z.uuid().optional(),
  category: deck.shape.category.optional(),
  status: z.enum(['draft', 'published']).optional(),
  search: z.string().trim().max(180).optional(),
});
export type ExportFilter = z.infer<typeof exportFilter>;

import { z } from 'zod';
export const cursor = z
  .string()
  .regex(/^[1-9]\d{0,18}$/)
  .refine((v) => v.length < 19 || v <= '9223372036854775807');
export const historyQuery = z.strictObject({ before: cursor.optional() });
export const readSchema = z.strictObject({ through: cursor });
export const sendSchema = z.union([
  z.strictObject({
    reply: cursor.optional(),
    body: z
      .string()
      .trim()
      .min(1)
      .max(2000)
      .regex(/^[^\x00]+$/),
  }),
  z.strictObject({ lesson: z.uuid(), reply: cursor.optional() }),
]);
export type SendInput = z.infer<typeof sendSchema>;
export type ReadInput = z.infer<typeof readSchema>;
export type HistoryQuery = z.infer<typeof historyQuery>;

export const typingSchema = z.strictObject({ active: z.boolean() });
export type TypingInput = z.infer<typeof typingSchema>;

export const replyQuery = z.strictObject({ reply: cursor.optional() });
export type ReplyQuery = z.infer<typeof replyQuery>;
export const actionSchema = z.discriminatedUnion('action', [
  z.strictObject({
    id: cursor,
    action: z.literal('react'),
    emoji: z.enum(['👍', '❤️', '😂', '😮', '😢', '👏']).nullable(),
  }),
  z.strictObject({ id: cursor, action: z.literal('pin'), active: z.boolean() }),
  z.strictObject({ id: cursor, action: z.literal('recall') }),
  z.strictObject({ id: cursor, action: z.literal('hide') }),
]);
export type MessageAction = z.infer<typeof actionSchema>;

export const libraryQuery = z.strictObject({
  kind: z.enum(['search', 'pins', 'images', 'files', 'audio']),
  q: z
    .string()
    .trim()
    .max(100)
    .regex(/^[^\u0000]*$/)
    .default(''),
  page: z.coerce.number().int().min(1).max(99999).default(1),
});
export type LibraryQuery = z.infer<typeof libraryQuery>;

import { z } from 'zod';
const cursor = z
  .string()
  .regex(/^[1-9]\d{0,18}$/)
  .refine((v) => v.length < 19 || v <= '9223372036854775807');
export const historyQuery = z.strictObject({ before: cursor.optional() });
export const readSchema = z.strictObject({ through: cursor });
export const sendSchema = z.union([
  z.strictObject({
    body: z
      .string()
      .trim()
      .min(1)
      .max(2000)
      .regex(/^[^\x00]+$/),
  }),
  z.strictObject({ lesson: z.uuid() }),
]);
export type SendInput = z.infer<typeof sendSchema>;
export type ReadInput = z.infer<typeof readSchema>;
export type HistoryQuery = z.infer<typeof historyQuery>;

export const typingSchema = z.strictObject({ active: z.boolean() });
export type TypingInput = z.infer<typeof typingSchema>;

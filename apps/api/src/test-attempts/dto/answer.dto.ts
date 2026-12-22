import { z } from 'zod';
export const answerSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('choice'),
    indexes: z
      .array(z.number().int().nonnegative())
      .min(1)
      .max(100)
      .refine((v) => new Set(v).size === v.length),
  }),
  z.strictObject({
    type: z.literal('text'),
    text: z.string().trim().min(1).max(50000),
  }),
]);
export type AnswerDto = z.infer<typeof answerSchema>;
export const savedAnswer = z.object({
  question_id: z.uuid(),
  saved_at: z.iso.datetime(),
  revision: z.number().int(),
});

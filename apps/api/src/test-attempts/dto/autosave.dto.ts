import { z } from 'zod';
import { answerSchema } from './answer.dto.js';
export const autosaveSchema = z.strictObject({
  revision: z.number().int().nonnegative(),
  answers: z
    .array(
      z.strictObject({ questionId: z.uuid(), answer: answerSchema.nullable() }),
    )
    .min(1)
    .max(100)
    .refine(
      (rows) => new Set(rows.map((r) => r.questionId)).size === rows.length,
      'Câu hỏi bị trùng.',
    ),
});
export type AutosaveDto = z.infer<typeof autosaveSchema>;
export const autosaveResponse = z.object({
  revision: z.number().int(),
  saved_at: z.iso.datetime(),
  count: z.number().int(),
});

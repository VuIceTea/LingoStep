import { z } from 'zod';
export const answerSchema = z
  .strictObject({
    sessionId: z.uuid(),
    cardId: z.uuid(),
    mode: z.enum(['choice', 'typing']),
    total: z.number().int().min(1).max(2147483647),
    position: z.number().int().positive(),
    answer: z.string().trim().min(1).max(10000),
  })
  .refine((value) => value.position <= value.total);
export type PracticeAnswer = z.infer<typeof answerSchema>;
export const practiceQuery = z.strictObject({
  page: z.coerce.number().int().min(1).max(100000).default(1),
});
export type PracticeQuery = z.infer<typeof practiceQuery>;

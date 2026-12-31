import { z } from 'zod';
export const decisionSchema = z
  .strictObject({
    id: z.uuid(),
    action: z.enum(['claim', 'dismiss', 'warn', 'day', 'week', 'ban']),
    note: z.string().trim().max(400).default(''),
  })
  .refine((v) => v.action === 'claim' || v.note.length > 0);
export type Decision = z.infer<typeof decisionSchema>;

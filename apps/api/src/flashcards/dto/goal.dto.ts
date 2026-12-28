import { z } from 'zod';
export const goalSchema = z.strictObject({
  target: z.number().int().min(1).max(500),
});
export type GoalDto = z.infer<typeof goalSchema>;

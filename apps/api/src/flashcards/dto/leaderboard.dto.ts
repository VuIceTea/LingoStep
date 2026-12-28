import { z } from 'zod';
export const boardQuery = z.strictObject({
  period: z.enum(['week', 'month', 'all']).default('week'),
});
export type BoardQuery = z.infer<typeof boardQuery>;

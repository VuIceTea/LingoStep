import { z } from 'zod';
export const retryDashboardSchema = z.strictObject({
  days: z.coerce.number().int().min(1).max(365).default(30),
  examTypeId: z.uuid().optional(),
});
export type RetryDashboardQuery = z.infer<typeof retryDashboardSchema>;

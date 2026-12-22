import { z } from 'zod';
export const notificationQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  unreadOnly: z.enum(['true', 'false']).default('false').transform(v => v === 'true'),
});
export type NotificationQuery = z.infer<typeof notificationQuerySchema>;

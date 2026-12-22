import { z } from 'zod';
export const deliveryStatus = z.enum(['pending', 'retry', 'awaiting_receipt', 'sent', 'invalid', 'failed', 'cancelled']);
export const deliveryQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: deliveryStatus.optional(), userId: z.uuid().optional(), notificationId: z.uuid().optional(),
});
export const retryDeliverySchema = z.strictObject({ reason: z.string().trim().min(1).max(1000) });
export type DeliveryQuery = z.infer<typeof deliveryQuerySchema>;
export type RetryDeliveryDto = z.infer<typeof retryDeliverySchema>;

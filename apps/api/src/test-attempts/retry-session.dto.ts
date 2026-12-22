import { z } from 'zod';
export const retrySessionSchema = z.strictObject({ clientRequestId: z.uuid() });
export type RetrySessionDto = z.infer<typeof retrySessionSchema>;

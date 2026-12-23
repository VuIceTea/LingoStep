import { z } from 'zod';

export const revokeCredentialSchema = z.strictObject({
  reason: z.string().trim().min(10).max(500),
});
export type RevokeCredentialDto = z.infer<typeof revokeCredentialSchema>;

import { z } from 'zod';
export const revokeSession = z.strictObject({
  id: z.union([z.uuid(), z.literal('others')]),
});

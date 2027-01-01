import { z } from 'zod';
export const driveInput = z.strictObject({
  drive: z.string().regex(/^[A-Z]:$/),
});

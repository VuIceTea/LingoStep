import { z } from 'zod';

export const feedQuery = z.strictObject({
  kind: z.enum(['all', 'milestone', 'badge', 'level', 'course']).default('all'),
  owner: z.uuid().optional(),
  page: z.coerce.number().int().min(1).max(99999).default(1),
});
export const cheerSchema = z.strictObject({
  owner: z.uuid(),
  key: z
    .string()
    .max(90)
    .regex(/^(badge|level|course|cards|tests|xp):[a-z0-9-]+$/),
  active: z.boolean(),
});
export type FeedQuery = z.infer<typeof feedQuery>;
export type Cheer = z.infer<typeof cheerSchema>;

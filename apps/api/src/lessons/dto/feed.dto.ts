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

const thread = cheerSchema.pick({ owner: true, key: true });
export const commentQuery = thread.extend({ page: feedQuery.shape.page });
export const commentSchema = thread.extend({
  body: z
    .string()
    .trim()
    .min(1)
    .max(1000)
    .refine((s) => !s.includes(String.fromCharCode(0))),
  parentId: z.uuid().optional(),
});
export type CommentQuery = z.infer<typeof commentQuery>;
export type CommentInput = z.infer<typeof commentSchema>;

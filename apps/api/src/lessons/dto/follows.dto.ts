import { z } from 'zod';

export const followsQuery = z.strictObject({
  tab: z.enum(['followers', 'following']),
  page: z.coerce.number().int().min(1).max(99999).default(1),
});
export type FollowsQuery = z.infer<typeof followsQuery>;

import { z } from 'zod';
const index = (max: number) =>
  z.coerce.number().int().min(0).max(max).default(0);
export const discoveryQuery = z.strictObject({
  q: z.string().trim().max(100).default(''),
  level: index(4),
  tier: index(6),
  follow: index(2),
  sort: index(4),
  page: z.coerce.number().int().min(1).max(99999).default(1),
});
export type DiscoveryQuery = z.infer<typeof discoveryQuery>;

export const matchingSchema = z.strictObject({
  learning_goal: z
    .enum(['ielts', 'toeic', 'conversation', 'work', 'academic'])
    .nullable(),
  english_level: z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']).nullable(),
  share_matching: z.boolean(),
});
export type Matching = z.infer<typeof matchingSchema>;

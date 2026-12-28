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

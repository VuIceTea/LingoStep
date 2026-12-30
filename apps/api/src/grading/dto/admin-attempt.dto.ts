import { z } from 'zod';
export const attemptFilters = z.strictObject({
  version: z.uuid().optional(),
  status: z
    .enum(['graded', 'in_progress', 'submitted', 'pending_review'])
    .optional(),
  search: z.string().trim().max(150).optional(),
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  quality: z.literal('1').optional(),
});
export type AttemptFilters = z.infer<typeof attemptFilters>;
export type Summary = {
  id: string;
  title: string;
  total: number;
  pending: number;
  graded: number;
  average: number | null;
  passed: number;
  minutes: number | null;
  bins: number[];
};

import { z } from 'zod';
export const intervalQuery = z.object({
  range: z.enum(['1', '24', '168']).default('24'),
});
export const acknowledge = z.strictObject({ id: z.number().int().positive() });
export type Sample = {
  at: number;
  api: number | null;
  db: number | null;
  media: number | null;
  disk: number | null;
  total: number;
  free: number;
  connections: number;
  limit: number;
  dbSize: number;
};
export type Incident = {
  id: number;
  metric: string;
  started: number;
  ended: number | null;
  seen: number | null;
  reason: string;
};

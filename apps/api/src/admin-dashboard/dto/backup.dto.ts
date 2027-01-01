import { z } from 'zod';
const scope = z.enum(['db', 'all', 'media']);
export const plan = z.strictObject({
  enabled: z.boolean(),
  scope,
  hour: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  frequency: z.enum(['day', 'week', 'month']),
  keep: z.union([z.literal(7), z.literal(14), z.literal(30), z.literal(90)]),
});
export const command = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('schedule'), plan }),
  z.strictObject({ action: z.literal('backup'), scope }),
  z.strictObject({
    action: z.literal('restore'),
    id: z.uuid(),
    confirm: z.string(),
  }),
]);
export type Plan = z.infer<typeof plan>;
export type Command = z.infer<typeof command>;
export type Scope = Plan['scope'];
export type Job = {
  id: string;
  code: string;
  scope: Scope;
  actor: string;
  started: number;
  finished: number | null;
  bytes: number;
  state: string;
  error: string;
  source: string | null;
  expired: number;
};

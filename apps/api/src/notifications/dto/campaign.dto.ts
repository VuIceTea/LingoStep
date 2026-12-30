import { z } from 'zod';
export const preferences = {
  lessons: 'course_update',
  tests: 'test_result',
  flashcards: 'flashcards_due',
  system: 'admin_campaign',
  credentials: 'credential_issued',
} as const;
const version = { id: z.uuid(), revision: z.number().int().positive() };
export const campaignSchema = z.union([
  z.strictObject({ action: z.literal('cancel'), ...version }),
  z
    .strictObject({
      action: z.enum(['draft', 'send', 'schedule']),
      id: version.id.optional(),
      revision: version.revision.optional(),
      title: z.string().trim().min(1).max(120),
      body: z.string().trim().max(1500),
      audience: z.string().min(1).max(60),
      topic: z.enum([
        'lessons',
        'tests',
        'flashcards',
        'system',
        'credentials',
      ]),
      in_app: z.boolean(),
      web_push: z.boolean(),
      scheduled_at: z.iso.datetime().optional(),
    })
    .refine(
      (v) =>
        !!v.id === !!v.revision &&
        (v.action === 'draft' || (!!v.body && (v.in_app || v.web_push))) &&
        (v.action === 'schedule') === !!v.scheduled_at,
    ),
]);
export type CampaignInput = z.infer<typeof campaignSchema>;
export type Audience = { key: string; name: string; size: number };
export type DeliverySummary = {
  id: string;
  ok: number;
  waiting: number;
  read: number;
  app: number;
  push: number;
  no_device: number;
  muted: number;
  push_failed: number;
};

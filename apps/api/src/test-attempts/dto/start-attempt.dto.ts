import { z } from 'zod';
export const startAttemptSchema = z.discriminatedUnion('mode', [
  z.strictObject({
    mode: z.literal('full'),
    testId: z.uuid(),
    enrollmentId: z.uuid().optional(),
    clientRequestId: z.uuid(),
  }),
  z.strictObject({
    mode: z.literal('practice'),
    testId: z.uuid(),
    sectionId: z.uuid(),
    clientRequestId: z.uuid(),
  }),
]);
export type StartAttemptDto = z.infer<typeof startAttemptSchema>;
export const attemptSummary = z.object({
  id: z.uuid(),
  test_version_id: z.uuid(),
  mode: z.string(),
  status: z.string(),
  started_at: z.iso.datetime(),
  deadline_at: z.iso.datetime().nullable(),
  revision: z.number().int(),
});

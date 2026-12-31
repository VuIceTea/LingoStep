import { z } from 'zod';
export const enrollmentAction = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('enroll'),
    course: z.uuid(),
    students: z
      .array(z.uuid())
      .min(1)
      .max(100)
      .refine(
        (v) => new Set(v.map((id) => id.toLowerCase())).size === v.length,
      ),
  }),
  z.strictObject({
    action: z.literal('cancel'),
    id: z.uuid(),
    updated: z.iso.datetime(),
  }),
]);
export type EnrollmentAction = z.infer<typeof enrollmentAction>;

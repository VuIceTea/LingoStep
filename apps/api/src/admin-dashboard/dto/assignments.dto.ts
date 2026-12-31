import { z } from 'zod';
export const scopeKeys = [
  'course.read',
  'course.edit',
  'media.upload',
  'grade',
  'course.progress',
  'course.publish',
] as const;
const pair = { course: z.uuid(), teacher: z.uuid() };
export const assignmentSchema = z.discriminatedUnion('action', [
  z.strictObject({ ...pair, action: z.literal('remove'), revision: z.uuid() }),
  z.strictObject({
    ...pair,
    action: z.literal('save'),
    revision: z.uuid().optional(),
    duty: z.enum(['lead', 'co', 'assistant']),
    rights: z
      .array(z.enum(scopeKeys))
      .min(1)
      .max(6)
      .refine(
        (a) =>
          a.includes('course.read') &&
          new Set(a).size === a.length &&
          (!a.includes('media.upload') || a.includes('course.edit')),
      ),
  }),
]);
export type AssignmentInput = z.infer<typeof assignmentSchema>;

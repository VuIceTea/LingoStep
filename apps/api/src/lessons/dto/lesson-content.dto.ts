import { z } from 'zod';
import { createLessonSchema } from './create-lesson.dto.js';
export const contentSchema = z
  .string()
  .transform((s, ctx) => {
    try {
      return JSON.parse(s) as unknown;
    } catch {
      ctx.addIssue({ code: 'custom', message: 'Dữ liệu bài học không hợp lệ' });
      return z.NEVER;
    }
  })
  .pipe(
    createLessonSchema
      .omit({ practiceTestId: true })
      .extend({
        id: z.uuid().optional(),
        updatedAt: z.iso.datetime().optional(),
        remove: z.array(z.uuid()).max(20).default([]),
      }),
  );
export type ContentInput = z.infer<typeof contentSchema>;
export const documents = {
  select: { id: true, name: true, size: true },
  orderBy: { created_at: 'asc' },
} as const;

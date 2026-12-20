import { z } from 'zod';

export const reorderLessonsSchema = z.strictObject({
  lessonIds: z
    .array(z.uuid().toLowerCase())
    .min(1)
    .refine(
      (ids) => new Set(ids).size === ids.length,
      'ID bài học không được trùng nhau.',
    )
    .meta({
      description: 'Toàn bộ ID bài học trong khóa học theo thứ tự mới.',
    }),
});
export type ReorderLessonsDto = z.infer<typeof reorderLessonsSchema>;

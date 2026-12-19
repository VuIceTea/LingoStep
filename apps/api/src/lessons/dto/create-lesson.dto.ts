import { z } from 'zod';

export const createLessonSchema = z.strictObject({
  position: z.number().int().min(1).max(2_147_483_647).meta({
    description: 'Thứ tự bài học trong khóa học, bắt đầu từ 1.',
  }),
  title: z.string().trim().min(1).max(200),
  // Markdown uses indentation and trailing spaces for formatting.
  contentMd: z.string().regex(/\S/, 'Nội dung bài học không được để trống.'),
  mediaId: z.uuid().nullable().optional(),
  practiceTestId: z.uuid().nullable().optional(),
  isRequired: z.boolean().optional(),
})
  .meta({
    example: {
      position: 1,
      title: 'TOEIC Part 1 – Mô tả tranh',
      contentMd: '## Mục tiêu\nNhận biết hành động của nhân vật trong tranh.',
      isRequired: false,
    },
  });

export type CreateLessonDto = z.infer<typeof createLessonSchema>;

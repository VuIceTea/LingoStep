import { z } from 'zod';
import { createLessonSchema } from './create-lesson.dto.js';

export const updateLessonSchema = createLessonSchema
  .omit({ position: true })
  .partial()
  .refine((dto) => Object.values(dto).some((value) => value !== undefined), {
    message: 'Cần cung cấp ít nhất một trường để cập nhật.',
  })
  .meta({
    description: 'Bỏ qua trường để giữ nguyên. Gửi null để gỡ liên kết media hoặc đề luyện tập.',
    example: {
      title: 'TOEIC Part 1 – Nhận biết hành động',
      mediaId: null
    },
  });

export type UpdateLessonDto = z.infer<typeof updateLessonSchema>;

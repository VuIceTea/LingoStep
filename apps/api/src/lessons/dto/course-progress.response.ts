import { z } from 'zod';

export const courseProgress = z.object({
  course_id: z.uuid(),
  status: z.enum(['active', 'completed']),
  completed_at: z.iso.datetime().nullable(),
  has_final_test: z.boolean(),
  total_lessons: z.number().int().nonnegative(),
  completed_lessons: z.number().int().nonnegative(),
  progress_percent: z.number().min(0).max(100).meta({
    description:
      'Tính theo bài bắt buộc, hoặc toàn bộ bài nếu không có bài bắt buộc.',
  }),
  lessons: z.array(
    z.object({
      lesson_id: z.uuid(),
      is_required: z.boolean(),
      completed: z.boolean(),
      completed_at: z.iso.datetime().nullable(),
    }),
  ),
});

export const lessonView = z.object({
  lesson_id: z.uuid(),
  last_viewed_at: z.iso.datetime(),
});
const resumeLesson = z.object({
  id: z.uuid(),
  title: z.string(),
  position: z.number().int().positive(),
  is_required: z.boolean(),
});
export const courseResume = z.object({
  course_id: z.uuid(),
  last_viewed: lessonView.nullable(),
  resume_lesson: resumeLesson.nullable(),
});

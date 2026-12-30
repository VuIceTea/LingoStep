import { z } from 'zod';

export const createdLesson = z.object({
  id: z.uuid(),
  course_id: z.uuid(),
  position: z.number().int().positive(),
  title: z.string(),
  content_md: z.string(),
  media_id: z.uuid().nullable(),
  media: z.object({
    kind: z.string(),
    mime_type: z.string(),
    status: z.string(),
    duration_ms: z.number().int().nullable(),
  }).nullable(),
  practice_test_id: z.uuid().nullable(),
  is_required: z.boolean(),
  created_at: z.iso.datetime(),
  updated_at: z.iso.datetime(),
});

export const lessonSummary = createdLesson.pick({
  id: true,
  course_id: true,
  position: true,
  title: true,
  is_required: true,
});
export const adminLessonSummary = createdLesson.omit({
  content_md: true,
  media_id: true,
  media: true,
  practice_test_id: true,
});
export const studentLessonDetail = createdLesson.omit({
  created_at: true,
  updated_at: true,
}).extend({documents:z.array(z.object({id:z.uuid(),name:z.string(),size:z.number()}))});

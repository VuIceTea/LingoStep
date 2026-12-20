import { z } from 'zod';

export const createdLesson = z.object({
  id: z.uuid(),
  course_id: z.uuid(),
  position: z.number().int().positive(),
  title: z.string(),
  content_md: z.string(),
  media_id: z.uuid().nullable(),
  practice_test_id: z.uuid().nullable(),
  is_required: z.boolean(),
  created_at: z.iso.datetime(),
  updated_at: z.iso.datetime(),
});

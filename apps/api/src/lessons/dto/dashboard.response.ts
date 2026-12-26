import { z } from 'zod';
import { courseProgress, courseResume } from './course-progress.response.js';

const recentCourse = courseResume.extend({
  title: z.string(),
  slug: z.string(),
  status: courseProgress.shape.status,
  progress_percent: courseProgress.shape.progress_percent,
});
const count = z.number().int().nonnegative();
export const learningDashboard = z.object({
  total_courses: count,
  active_courses: count,
  completed_courses: count,
  completed_lessons: count,
  recent_courses: z.array(recentCourse).max(5),
});

export const myCoursesResponse = z.array(
  z.object({
    id: z.uuid(),
    title: z.string(),
    slug: z.string(),
    level: z.number().nullable(),
    skills: z.array(z.string()),
    cover: z.string().nullable(),
    exam_type: z.object({ name: z.string(), code: z.string() }),
    status: courseProgress.shape.status,
    recent_at: z.iso.datetime(),
    started: z.boolean(),
    resume_lesson: courseResume.shape.resume_lesson,
    has_final_test: z.boolean(),
    progress_percent: courseProgress.shape.progress_percent,
    completed: count,
    _count: z.object({ lessions: count }),
  }),
);

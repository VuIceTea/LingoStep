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

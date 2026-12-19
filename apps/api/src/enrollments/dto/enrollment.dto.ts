import { z } from 'zod';
import { paginationMetaSchema } from '../../common/swagger/pagination.responses.js';

export const enrollSchema = z.strictObject({
  courseId: z.uuid().meta({ description: 'ID khóa học cần đăng ký' }),
});
export const enrollmentQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type EnrollDto = z.infer<typeof enrollSchema>;
export type EnrollmentQueryDto = z.infer<typeof enrollmentQuerySchema>;

export const enrollmentResponse = z.object({
  id: z.uuid(),
  course_id: z.uuid(),
  status: z.enum(['active', 'completed']),
  enrolled_at: z.iso.datetime(),
  completed_at: z.iso.datetime().nullable(),
  course: z.object({ id: z.uuid(), title: z.string(), slug: z.string() }),
});
export const enrollmentPage = z.object({
  data: z.array(enrollmentResponse),
  meta: paginationMetaSchema,
});
export const courseAccess = z.object({ hasAccess: z.boolean() });

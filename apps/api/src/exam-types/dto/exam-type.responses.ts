import { z } from 'zod';
import { ExamTypeStatus } from '../../common/enums/exam-type-status.enum.js';
import { errorResponse } from '../../common/dto/error-responses.js';

export const publicExamType = z.object({
  id: z.uuid().meta({ example: '401511bf-9ab1-4149-9a4a-cacaa9325a0e' }),
  code: z.string().meta({ example: 'TOEIC' }),
  name: z.string().meta({ example: 'TOEIC Listening & Reading' }),
});
export const createdExamType = publicExamType.extend({
  status: z.enum(ExamTypeStatus).meta({ example: ExamTypeStatus.ACTIVE }),
});
export const adminExamType = createdExamType.extend({
  _count: z.object({ courses: z.number().int().nonnegative(), tests: z.number().int().nonnegative() }),
  created_at: z.iso.datetime().meta({ example: '2026-12-16T07:28:21.451Z' }),
  updated_at: z.iso.datetime().meta({ example: '2026-12-17T08:30:00.000Z' }),
});
export const examTypePage = z.object({
  data: z.array(adminExamType),
  meta: z
    .object({
      page: z.number().int(),
      limit: z.number().int(),
      total: z.number().int(),
      totalPages: z.number().int(),
      hasNextPage: z.boolean(),
      hasPreviousPage: z.boolean(),
    })
    .meta({
      example: {
        page: 1,
        limit: 20,
        total: 1,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    }),
});
export const notFound = errorResponse('Không tìm thấy loại kỳ thi.', {
  statusCode: 404,
  error: 'Not Found',
  message: 'Không tìm thấy loại kỳ thi.',
});
export const duplicateCode = errorResponse('Mã kỳ thi đã tồn tại.', {
  statusCode: 409,
  error: 'Conflict',
  message: 'Mã kỳ thi đã tồn tại.',
});

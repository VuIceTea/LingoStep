import { z } from 'zod';
import { ExamTypeStatus } from '../../common/enums/exam-type-status.enum.js';

export const queryExamTypeSchema = z.strictObject({
  search: z.string().trim().max(150).optional().meta({
    description: 'Tìm kiếm theo mã hoặc tên loại kỳ thi',
    example: 'TOEIC',
  }),

  status: z.enum(ExamTypeStatus).optional().meta({
    description: 'Lọc theo trạng thái loại kỳ thi',
    example: 'active',
  }),

  page: z.coerce.number().int().min(1).default(1).meta({
    description: 'Số trang hiện tại, bắt đầu từ 1',
    example: 1,
  }),

  limit: z.coerce.number().int().min(1).max(100).default(20).meta({
    description: 'Số bản ghi mỗi trang, tối đa 100',
    example: 20,
  }),
});

export type QueryExamTypeDto = z.infer<typeof queryExamTypeSchema>;
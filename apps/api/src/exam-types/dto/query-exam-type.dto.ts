import { z } from 'zod';
import { ExamTypeStatus } from '../../common/enums/exam-type-status.enum.js';

export const queryExamTypeSchema = z.strictObject({
  search: z.string().trim().max(150).optional(),
  status: z.enum(ExamTypeStatus).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type QueryExamTypeDto = z.infer<typeof queryExamTypeSchema>;

import { z } from 'zod';
import { ExamTypeStatus } from '../../common/enums/exam-type-status.enum.js';

export const updateExamTypeStatusSchema = z.strictObject({
  status: z.enum(ExamTypeStatus),
}).meta({
  example: {
    status: 'inactive',
  }
});

export type UpdateExamTypeStatusDto = z.infer<typeof updateExamTypeStatusSchema>;

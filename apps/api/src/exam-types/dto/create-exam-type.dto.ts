import { z } from 'zod';
import { ExamTypeStatus } from '../../common/enums/exam-type-status.enum.js';

export const createExamTypeSchema = z.strictObject({
  code: z
    .string()
    .trim()
    .min(1)
    .max(32)
    .regex(/^[a-zA-Z0-9]+(?:[-_][a-zA-Z0-9]+)*$/, 'Mã kỳ thi không hợp lệ.')
    .toUpperCase(),
  name: z.string().trim().min(1).max(150),
  status: z.enum(ExamTypeStatus).default(ExamTypeStatus.ACTIVE),
}).meta({
  example: {
    code: 'TOEIC',
    name: 'TOEIC Listening & Reading',
    status: 'active',
  }
});

export type CreateExamTypeDto = z.infer<typeof createExamTypeSchema>;

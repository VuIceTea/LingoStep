import { z } from 'zod';
import { createExamTypeSchema } from './create-exam-type.dto.js';

export const updateExamTypeSchema = createExamTypeSchema
  .omit({ status: true })
  .partial()
  .refine((dto) => dto.code !== undefined || dto.name !== undefined, {
    message: 'Cần cung cấp mã hoặc tên kỳ thi.',
  }).meta({
    example: {
      name: 'TOEIC L&R 450'
    }
  });

export type UpdateExamTypeDto = z.infer<typeof updateExamTypeSchema>;

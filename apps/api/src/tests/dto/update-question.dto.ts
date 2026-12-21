import { z } from 'zod';
import {
  createQuestionSchema,
  createdQuestion,
} from './create-question.dto.js';

export const updateQuestionSchema = z
  .strictObject({
    promptMd: createQuestionSchema.shape.promptMd.optional(),
    imageId: createQuestionSchema.shape.imageId,
    choices: createQuestionSchema.shape.choices,
    maxPoints: createdQuestion.shape.max_points.optional(),
  })
  .refine((dto) => Object.values(dto).some((value) => value !== undefined), {
    message: 'Cần cung cấp ít nhất một trường để cập nhật.',
  })
  .meta({
    example: { promptMd: 'She ___ to work every day.', maxPoints: 1.5 },
  });
export type UpdateQuestionDto = z.infer<typeof updateQuestionSchema>;

export const reorderQuestionsSchema = z.strictObject({
  questionIds: z
    .array(z.uuid().toLowerCase())
    .min(1)
    .refine(
      (ids) => new Set(ids).size === ids.length,
      'ID câu hỏi không được trùng nhau.',
    )
    .meta({ description: 'Toàn bộ ID câu hỏi trong nhóm theo thứ tự mới.' }),
});
export type ReorderQuestionsDto = z.infer<typeof reorderQuestionsSchema>;

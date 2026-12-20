import { z } from 'zod';
import { createQuestionGroupSchema } from './create-question-group.dto.js';

export const updateQuestionGroupSchema = createQuestionGroupSchema
  .omit({ position: true })
  .refine((dto) => Object.values(dto).some((v) => v !== undefined), {
    message: 'Cần cung cấp ít nhất một trường để cập nhật.',
  })
  .meta({
    example: {
      promptMd: '**Questions 1–3** refer to the following conversation.',
      audioId: null,
    },
  });
export type UpdateQuestionGroupDto = z.infer<typeof updateQuestionGroupSchema>;

export const reorderQuestionGroupsSchema = z.strictObject({
  groupIds: z
    .array(z.uuid().toLowerCase())
    .min(1)
    .refine(
      (ids) => new Set(ids).size === ids.length,
      'ID nhóm câu hỏi không được trùng nhau.',
    )
    .meta({
      description: 'Toàn bộ ID nhóm câu hỏi trong phần thi theo thứ tự mới.',
    }),
});
export type ReorderQuestionGroupsDto = z.infer<
  typeof reorderQuestionGroupsSchema
>;

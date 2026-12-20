import { z } from 'zod';
import { createTestSectionSchema } from './create-test-section.dto.js';

export const updateTestSectionSchema = createTestSectionSchema
  .omit({ position: true })
  .partial()
  .refine((dto) => Object.values(dto).some((v) => v !== undefined), {
    message: 'Cần cung cấp ít nhất một trường để cập nhật.',
  })
  .meta({ example: { title: 'Photographs', suggestedSeconds: 360 } });
export type UpdateTestSectionDto = z.infer<typeof updateTestSectionSchema>;

export const reorderTestSectionsSchema = z.strictObject({
  sectionIds: z
    .array(z.uuid().toLowerCase())
    .min(1)
    .refine(
      (ids) => new Set(ids).size === ids.length,
      'ID phần thi không được trùng nhau.',
    )
    .meta({ description: 'Toàn bộ ID phần thi theo thứ tự mới.' }),
});
export type ReorderTestSectionsDto = z.infer<typeof reorderTestSectionsSchema>;

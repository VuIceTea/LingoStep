import { z } from 'zod';

export const queryAdminTestSchema = z.strictObject({
  search: z
    .string()
    .trim()
    .max(150)
    .optional()
    .meta({
      description: 'Tìm theo tên đề thi, không phân biệt hoa thường.',
      example: 'TOEIC',
    }),
  examTypeId: z.uuid().optional().meta({ description: 'ID loại kỳ thi.' }),
  archived: z
    .enum(['true', 'false'])
    .optional()
    .meta({
      description:
        'true lấy đề đã lưu trữ, false lấy đề chưa lưu trữ. Bỏ qua để lấy tất cả.',
    }),
  page: z.coerce.number().int().min(1).max(2_147_483_647).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type QueryAdminTestDto = z.infer<typeof queryAdminTestSchema>;

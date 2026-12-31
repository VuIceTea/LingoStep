import { z } from 'zod';
export const auditQuery = z.object({
  days: z.enum(['1', '7', '30', '90']).default('30'),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  q: z.string().trim().max(150).optional(),
  area: z.string().max(100).optional(),
  actorId: z.uuid().optional(),
  action: z.enum(['Thêm mới', 'Chỉnh sửa', 'Xóa']).optional(),
  result: z.enum(['ok', 'fail']).optional(),
});
export type AuditQuery = z.infer<typeof auditQuery>;

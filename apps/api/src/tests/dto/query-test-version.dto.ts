import { z } from 'zod';
import { queryAdminTestSchema } from './query-admin-test.dto.js';

export const versionStatus = z.enum(['draft', 'published', 'archived']);
export const queryTestVersionSchema = queryAdminTestSchema
  .pick({ page: true, limit: true })
  .extend({
    status: versionStatus
      .optional()
      .meta({
        description: 'Lọc theo trạng thái phiên bản. Bỏ qua để xem tất cả.',
      }),
  });
export type QueryTestVersionDto = z.infer<typeof queryTestVersionSchema>;

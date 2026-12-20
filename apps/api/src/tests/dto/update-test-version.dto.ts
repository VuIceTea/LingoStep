import type { z } from 'zod';
import { createTestSchema } from './create-test.dto.js';
import { createTestVersionSchema } from './create-test-version.dto.js';

export const updateTestVersionSchema = createTestVersionSchema
  .extend({
    titleSnapshot: createTestSchema.shape.title.meta({
      description: 'Tên riêng của phiên bản, không thay đổi tên đề gốc.',
    }),
  })
  .partial()
  .refine(
    (dto) =>
      dto.titleSnapshot !== undefined || dto.durationSeconds !== undefined,
    { message: 'Cần cung cấp tên phiên bản hoặc thời gian làm bài.' },
  )
  .meta({
    example: {
      titleSnapshot: 'TOEIC Listening & Reading 02',
      durationSeconds: 7200,
    },
  });
export type UpdateTestVersionDto = z.infer<typeof updateTestVersionSchema>;

import { scoringConfigSchema } from '../../grading/scoring-scale.js';
import { z } from 'zod';
import { createTestSchema } from './create-test.dto.js';
import { createTestVersionSchema } from './create-test-version.dto.js';

export const updateTestVersionSchema = createTestVersionSchema
  .extend({
    scoringConfig: scoringConfigSchema.optional(),
    titleSnapshot: createTestSchema.shape.title.meta({
      description: 'Tên riêng của phiên bản, không thay đổi tên đề gốc.',
    }),
  })
  .partial()
  .refine(
    (dto) =>
      dto.titleSnapshot !== undefined ||
      dto.durationSeconds !== undefined ||
      dto.scoringConfig !== undefined,
    { message: 'Cần cung cấp tên phiên bản hoặc thời gian làm bài.' },
  )
  .meta({
    example: {
      titleSnapshot: 'TOEIC Listening & Reading 02',
      durationSeconds: 7200,
    },
  });
export type UpdateTestVersionDto = z.infer<typeof updateTestVersionSchema>;

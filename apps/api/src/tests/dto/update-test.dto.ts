import type { z } from 'zod';
import { createTestSchema } from './create-test.dto.js';

export const updateTestSchema = createTestSchema
  .pick({ title: true, slug: true })
  .partial()
  .refine((dto) => dto.title !== undefined || dto.slug !== undefined, {
    message: 'Cần cung cấp tên hoặc slug đề thi.',
  })
  .meta({
    example: {
      title: 'TOEIC Listening & Reading 02',
      slug: 'toeic-listening-reading-02',
    },
  });
export type UpdateTestDto = z.infer<typeof updateTestSchema>;

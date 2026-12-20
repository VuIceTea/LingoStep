import { z } from 'zod';

export const createTestSchema = z
  .strictObject({
    examTypeId: z.uuid(),
    title: z.string().trim().min(1).max(200),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(3)
      .max(200)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug không hợp lệ.'),
  })
  .meta({
    example: {
      examTypeId: '401511bf-9ab1-4149-9a4a-cacaa9325a0e',
      title: 'TOEIC Listening & Reading 01',
      slug: 'toeic-listening-reading-01',
    },
  });
export type CreateTestDto = z.infer<typeof createTestSchema>;

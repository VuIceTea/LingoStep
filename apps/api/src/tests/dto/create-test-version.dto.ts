import { z } from 'zod';

export const createTestVersionSchema = z.strictObject({
  durationSeconds: z
    .number()
    .int()
    .positive()
    .max(2_147_483_647)
    .meta({ description: 'Thời gian làm bài tính bằng giây.', example: 7200 }),
});
export type CreateTestVersionDto = z.infer<typeof createTestVersionSchema>;

export const createdTestVersion = z.object({
  id: z.uuid(),
  test_id: z.uuid(),
  version_no: z.number().int().positive(),
  status: z.literal('draft'),
  title_snapshot: z.string(),
  duration_seconds: z.number().int().positive(),
  scoring_config: z.object({}),
  published_at: z.null(),
  created_at: z.iso.datetime(),
  updated_at: z.iso.datetime(),
});

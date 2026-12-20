import { z } from 'zod';

const positiveInt = z.number().int().positive().max(2_147_483_647);
const skill = z.enum([
  'listening',
  'reading',
  'writing',
  'speaking',
  'grammar',
  'vocabulary',
]);
const gradingMode = z.enum(['auto', 'manual']);

export const createTestSectionSchema = z
  .strictObject({
    code: z
      .string()
      .trim()
      .min(1)
      .max(32)
      .regex(/^[a-zA-Z0-9]+(?:[-_][a-zA-Z0-9]+)*$/, 'Mã phần thi không hợp lệ.')
      .toUpperCase(),
    title: z.string().trim().min(1).max(200),
    skill,
    position: positiveInt,
    suggestedSeconds: positiveInt
      .nullable()
      .optional()
      .meta({
        description:
          'Thời gian đề xuất tính bằng giây. Bỏ qua nếu không giới hạn riêng.',
      }),
    gradingMode,
  })
  .meta({
    example: {
      code: 'PART_1',
      title: 'Photographs',
      skill: 'listening',
      position: 1,
      suggestedSeconds: 300,
      gradingMode: 'auto',
    },
  });
export type CreateTestSectionDto = z.infer<typeof createTestSectionSchema>;

export const createdTestSection = z.object({
  id: z.uuid(),
  test_version_id: z.uuid(),
  code: z.string(),
  title: z.string(),
  skill,
  position: positiveInt,
  suggested_seconds: positiveInt.nullable(),
  grading_mode: gradingMode,
  rubric_config: z.looseObject({}).nullable(),
});

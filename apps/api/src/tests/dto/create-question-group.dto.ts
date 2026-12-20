import { z } from 'zod';

export const createQuestionGroupSchema = z
  .strictObject({
    position: z.number().int().positive().max(2_147_483_647),
    promptMd: z
      .string()
      .regex(/\S/, 'Nội dung Markdown không được để trống.')
      .nullable()
      .optional(),
    audioId: z
      .uuid()
      .nullable()
      .optional()
      .meta({ description: 'ID tệp audio đã sẵn sàng (ready).' }),
    transcript: z.string().trim().min(1).nullable().optional(),
  })
  .meta({
    example: {
      position: 1,
      promptMd: '**Questions 1–3** refer to the following conversation.',
    },
  });
export type CreateQuestionGroupDto = z.infer<typeof createQuestionGroupSchema>;

export const createdQuestionGroup = z.object({
  id: z.uuid(),
  test_version_id: z.uuid(),
  section_id: z.uuid(),
  position: z.number().int().positive(),
  prompt_md: z.string().nullable(),
  audio_id: z.uuid().nullable(),
  transcript: z.string().nullable(),
});

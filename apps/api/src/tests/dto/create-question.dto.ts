import { z } from 'zod';

const type = z.enum(['choice', 'fill_blank', 'essay']);
const subtype = z.enum(['single', 'multiple', 'text']);
const points = z.number().positive().max(999999.99).multipleOf(0.01);
const choices = z
  .array(z.string().trim().min(1))
  .min(2)
  .refine(
    (items) => new Set(items).size === items.length,
    'Các lựa chọn không được trùng nhau.',
  );

export const createQuestionSchema = z
  .strictObject({
    position: z.number().int().positive().max(2147483647),
    type,
    subtype: subtype
      .optional()
      .meta({
        description:
          'choice dùng single (mặc định) hoặc multiple. fill_blank và essay dùng text.',
      }),
    promptMd: z.string().regex(/\S/, 'Nội dung câu hỏi không được để trống.'),
    imageId: z.uuid().nullable().optional(),
    choices: choices
      .optional()
      .meta({
        description:
          'Chỉ dùng cho trắc nghiệm, ít nhất hai lựa chọn khác nhau.',
      }),
    maxPoints: points.default(10),
  })
  .superRefine((dto, ctx) => {
    if (dto.type === 'choice') {
      if (!dto.choices)
        ctx.addIssue({
          code: 'custom',
          path: ['choices'],
          message: 'Câu trắc nghiệm cần có lựa chọn.',
        });
      if (dto.subtype === 'text')
        ctx.addIssue({
          code: 'custom',
          path: ['subtype'],
          message: 'Chọn single hoặc multiple.',
        });
    } else {
      if (dto.choices)
        ctx.addIssue({
          code: 'custom',
          path: ['choices'],
          message: 'Chỉ câu trắc nghiệm được có lựa chọn.',
        });
      if (dto.subtype !== undefined && dto.subtype !== 'text')
        ctx.addIssue({
          code: 'custom',
          path: ['subtype'],
          message: 'Câu trả lời dạng văn bản phải dùng text.',
        });
    }
  })
  .meta({
    example: {
      position: 1,
      type: 'choice',
      subtype: 'single',
      promptMd: 'She ___ to work every day.',
      choices: ['go', 'goes', 'going', 'gone'],
      maxPoints: 1,
    },
  });
export type CreateQuestionDto = z.infer<typeof createQuestionSchema>;

export const createdQuestion = z.object({
  id: z.uuid(),
  test_version_id: z.uuid(),
  section_id: z.uuid(),
  group_id: z.uuid(),
  position: z.number().int().positive(),
  type,
  subtype,
  prompt_md: z.string(),
  image_id: z.uuid().nullable(),
  choice_config: z.object({ choices }).nullable(),
  max_points: points,
});

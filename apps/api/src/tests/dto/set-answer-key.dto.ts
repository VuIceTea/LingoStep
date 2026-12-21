import { z } from 'zod';

const keyData = z.union([
  z.strictObject({
    correctIndexes: z
      .array(z.number().int().nonnegative())
      .min(1)
      .refine(
        (values) => new Set(values).size === values.length,
        'Chỉ số đáp án không được trùng nhau.',
      )
      .meta({
        description:
          'Chỉ số lựa chọn bắt đầu từ 0. Ví dụ [1] là B, [0, 2] là A và C.',
      }),
  }),
  z.strictObject({
    acceptedAnswers: z
      .array(z.string().trim().min(1))
      .min(1)
      .refine(
        (values) => new Set(values).size === values.length,
        'Đáp án điền từ không được trùng nhau.',
      )
      .meta({
        description: 'Các cách trả lời được chấp nhận cho câu điền từ.',
      }),
  }),
]);

export const setAnswerKeySchema = z
  .strictObject({
    keyData,
    explanationMd: z
      .string()
      .regex(/\S/, 'Lời giải không được để trống.')
      .nullable()
      .optional(),
  })
  .meta({
    example: {
      keyData: { correctIndexes: [1] },
      explanationMd: '**She** là chủ ngữ ngôi thứ ba số ít nên dùng **goes**.',
    },
  });
export type SetAnswerKeyDto = z.infer<typeof setAnswerKeySchema>;

export const answerKeyResponse = z.object({
  question_id: z.uuid(),
  key_data: keyData,
  explanation_md: z.string().nullable(),
});

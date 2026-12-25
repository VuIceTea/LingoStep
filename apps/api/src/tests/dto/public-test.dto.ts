import { z } from 'zod';
import { paginationMetaSchema } from '../../common/dto/pagination.responses.js';
import { createExamTypeSchema } from '../../exam-types/dto/create-exam-type.dto.js';
import { publicExamType } from '../../exam-types/dto/exam-type.responses.js';
import { queryAdminTestSchema } from './query-admin-test.dto.js';

export const publicTestQuery = queryAdminTestSchema
  .omit({ archived: true })
  .extend({
    examTypeCode: createExamTypeSchema.shape.code
      .optional()
      .meta({ description: 'Mã loại kỳ thi', example: 'TOEIC' }),
  });
export type PublicTestQuery = z.infer<typeof publicTestQuery>;
const count = z.number().int().nonnegative();
const summary = z.object({
  id: z.uuid(),
  slug: z.string(),
  title: z.string(),
  exam_type: publicExamType,
  published_at: z.iso.datetime(),
  duration_seconds: z.number().int().positive(),
  total_sections: count,
  total_questions: count,
});
export const publicTestPage = z.object({
  data: summary.array(),
  meta: paginationMetaSchema,
});
export const publicTestDetail = summary.extend({
  attempts: count,
  sections: z.array(
    z.object({
      id: z.uuid(),
      code: z.string(),
      title: z.string(),
      skill: z.string(),
      position: z.number().int().positive(),
      suggested_seconds: z.number().int().positive().nullable(),
      total_questions: count,
    }),
  ),
});

export const personalTest = z.object({
  saved: z.boolean(),
  scale: z.string().nullable(),
  maximum: z.number().nullable(),
  attempts: z.array(
    z.object({
      id: z.uuid(),
      mode: z.string(),
      status: z.string(),
      started_at: z.iso.datetime(),
      deadline_at: z.iso.datetime().nullable(),
      sectionId: z.uuid().nullable(),
      score: z.number().nullable(),
    }),
  ),
});

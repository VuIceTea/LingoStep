import { z } from 'zod';
import { paginationMetaSchema } from '../../common/dto/pagination.responses.js';
import { publicExamType } from '../../exam-types/dto/exam-type.responses.js';

export const adminTest = z.object({
  id: z.uuid(),
  exam_type_id: z.uuid(),
  owner_id: z.uuid(),
  title: z.string(),
  slug: z.string(),
  archived_at: z.iso.datetime().nullable(),
  created_at: z.iso.datetime(),
  updated_at: z.iso.datetime(),
});

const adminTestSummary = adminTest.extend({
  exam_type: publicExamType,
  owner: z.object({ id: z.uuid(), display_name: z.string() }),
});
export const adminTestPage = z.object({
  data: adminTestSummary
    .extend({
      version_no: z.number().int().nullable(),
      section_count: z.number().int().nonnegative(),
      question_count: z.number().int().nonnegative(),
    })
    .array(),
  meta: paginationMetaSchema,
});
export const adminTestDetail = adminTestSummary.extend({
  _count: z.object({ testVersions: z.number().int().nonnegative() }),
});

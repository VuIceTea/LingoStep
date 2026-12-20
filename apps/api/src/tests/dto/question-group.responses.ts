import { z } from 'zod';
import { createdQuestionGroup } from './create-question-group.dto.js';

const countedGroup = createdQuestionGroup.extend({
  _count: z.object({ questions: z.number().int().nonnegative() }),
});
export const questionGroupList = countedGroup
  .omit({ prompt_md: true, transcript: true })
  .array();
export const questionGroupDetail = countedGroup.extend({
  audio: z
    .object({
      id: z.uuid(),
      mime_type: z.string(),
      duration_ms: z.number().int().nullable(),
      status: z.string(),
    })
    .nullable(),
});

import { z } from 'zod';

const issue = z.object({
  code: z.enum([
    'NOT_DRAFT',
    'TEST_ARCHIVED',
    'EXAM_TYPE_INACTIVE',
    'NO_SECTIONS',
    'NO_GROUPS',
    'NO_QUESTIONS',
    'INVALID_AUDIO',
    'INVALID_IMAGE',
    'INVALID_QUESTION',
    'INVALID_GRADING_MODE',
    'MISSING_ANSWER_KEY',
    'INVALID_ANSWER_KEY',
  ]),
  message: z.string(),
  section_id: z.uuid().optional(),
  group_id: z.uuid().optional(),
  question_id: z.uuid().optional(),
});
export type PublishIssue = z.infer<typeof issue>;
export const publishCheckResponse = z.object({
  test_id: z.uuid(),
  version_id: z.uuid(),
  can_publish: z.boolean(),
  issues: z.array(issue),
});

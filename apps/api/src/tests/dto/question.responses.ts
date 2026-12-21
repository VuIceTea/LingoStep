import { z } from 'zod';
import { createdQuestion } from './create-question.dto.js';

const adminQuestion = createdQuestion.extend({
  has_answer_key: z
    .boolean()
    .meta({ description: 'Có bản ghi đáp án cho câu hỏi này.' }),
});
export const questionList = adminQuestion.array();
export const questionDetail = adminQuestion.extend({
  image: z
    .object({ id: z.uuid(), mime_type: z.string(), status: z.string() })
    .nullable(),
});

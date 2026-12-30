import { z } from 'zod';
import { createTestSectionSchema } from './create-test-section.dto.js';
import { createdQuestion } from './create-question.dto.js';
const id = z.uuid().optional();
const question = z
  .strictObject({
    id,
    text: z.string().trim().min(1),
    answers: createdQuestion.shape.choice_config.unwrap().shape.choices,
    correct: z.number().int().min(0),
    why: z.string(),
    image: z.uuid().nullable(),
    points: createdQuestion.shape.max_points,
  })
  .refine((q) => q.correct < q.answers.length);
const group = z.strictObject({
  id,
  name: z.string(),
  audio: z.uuid().nullable(),
  qs: z.array(question),
});
const part = z.strictObject({
  id,
  name: createTestSectionSchema.shape.title,
  skill: createTestSectionSchema.shape.skill,
  groups: z.array(group),
});
export const structureSchema = z.strictObject({
  versionId: z.uuid().nullable(),
  revision: z.iso.datetime().nullable(),
  seconds: z.number().int().positive().max(2147483647),
  parts: z.array(part),
});
export type StructureDto = z.infer<typeof structureSchema>;

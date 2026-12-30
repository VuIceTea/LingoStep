import { z } from 'zod';
import { createTestSectionSchema } from './create-test-section.dto.js';
import { createdQuestion } from './create-question.dto.js';
const id = z.uuid().optional();
const common = {
  id,
  text: z.string().trim().min(1),
  why: z.string(),
  image: z.uuid().nullable(),
  points: createdQuestion.shape.max_points,
};
const choices = createdQuestion.shape.choice_config.unwrap().shape.choices;
const index = z.number().int().nonnegative();
export const structureQuestionSchema = z.union([
  z
    .strictObject({
      ...common,
      kind: z.literal('single').default('single'),
      answers: choices,
      correct: index,
    })
    .refine((q) => q.correct < q.answers.length),
  z
    .strictObject({
      ...common,
      kind: z.literal('multiple'),
      answers: choices,
      correct: z.array(index).min(2),
    })
    .refine(
      (q) =>
        new Set(q.correct).size === q.correct.length &&
        q.correct.every((i) => i < q.answers.length),
    ),
  z.strictObject({
    ...common,
    kind: z.literal('fill_blank'),
    answers: z
      .array(z.string().trim().min(1))
      .min(1)
      .refine((a) => new Set(a).size === a.length),
    correct: z.null(),
  }),
  z.strictObject({
    ...common,
    kind: z.literal('essay'),
    answers: z.array(z.string()).length(0),
    correct: z.null(),
    why: z.literal(''),
  }),
]);
const group = z.strictObject({
  id,
  name: z.string(),
  audio: z.uuid().nullable(),
  qs: z.array(structureQuestionSchema),
});
const part = z.strictObject({
  id,
  name: createTestSectionSchema.shape.title,
  manual: z.boolean().optional(),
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

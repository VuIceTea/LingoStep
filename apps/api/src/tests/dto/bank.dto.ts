import { z } from 'zod';
import { structureQuestionSchema } from './structure.dto.js';
import { createTestSectionSchema } from './create-test-section.dto.js';
const skill = createTestSectionSchema.shape.skill;
const difficulty = z.enum(['easy', 'medium', 'hard']);
const positive = z.number().int().positive().max(2147483647);
export const bankInput = z.strictObject({
  examTypeId: z.uuid(),
  skill,
  difficulty,
  question: structureQuestionSchema.refine((q) => !q.id && !q.image),
});
export const bankEdit = bankInput.extend({ revision: positive });
export const bankQuery = z.strictObject({
  search: z.string().trim().max(200).optional(),
  examTypeId: z.uuid().optional(),
  skill: skill.optional(),
  difficulty: difficulty.optional(),
  kind: z.enum(['single', 'multiple', 'fill_blank', 'essay']).optional(),
  page: z.coerce.number().int().min(1).max(1000000).default(1),
});
const variants = {
  copies: z.number().int().min(1).max(10).optional(),
  shuffleQuestions: z.boolean().optional(),
  shuffleAnswers: z.boolean().optional(),
};
export const bankBuild = z
  .strictObject({
    ...variants,
    title: z.string().trim().min(1).max(200),
    minutes: z.number().int().min(1).max(1440),
    items: z
      .array(z.strictObject({ id: positive, revision: positive }))
      .min(1)
      .max(500)
      .refine((rows) => new Set(rows.map((r) => r.id)).size === rows.length),
  })
  .refine(
    (v) =>
      (v.copies ?? 1) * v.items.length <= 1000 &&
      ((v.copies ?? 1) === 1 ||
        (v.title.length <= 190 && (v.shuffleQuestions || v.shuffleAnswers))),
  );
export type BankInput = z.infer<typeof bankInput>;
export type BankEdit = z.infer<typeof bankEdit>;
export type BankQuery = z.infer<typeof bankQuery>;
export type BankBuild = z.infer<typeof bankBuild>;

const percentage = z.number().int().min(0).max(100);
export const sampleSchema = z
  .strictObject({
    examTypeId: z.uuid(),
    count: positive.max(500),
    skills: z
      .array(z.strictObject({ skill, count: positive.max(500) }))
      .min(1)
      .max(6),
    ratios: z.strictObject({
      easy: percentage,
      medium: percentage,
      hard: percentage,
    }),
  })
  .refine(
    (v) =>
      new Set(v.skills.map((s) => s.skill)).size === v.skills.length &&
      v.skills.reduce((n, x) => n + x.count, 0) === v.count &&
      Object.values(v.ratios).reduce((a, b) => a + b, 0) === 100,
  );
export type SampleInput = z.infer<typeof sampleSchema>;

export const presetSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(80),
    config: z.strictObject({
      ...variants,
      sample: sampleSchema,
      minutes: bankBuild.shape.minutes,
    }),
  })
  .refine(
    ({ config: c }) =>
      (c.copies ?? 1) * c.sample.count <= 1000 &&
      ((c.copies ?? 1) === 1 || c.shuffleQuestions || c.shuffleAnswers),
  );
export type PresetInput = z.infer<typeof presetSchema>;

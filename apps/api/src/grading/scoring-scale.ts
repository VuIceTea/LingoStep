import { z } from 'zod';
const table = z
  .array(
    z.strictObject({
      minRaw: z.number().finite().nonnegative(),
      score: z.number().finite().nonnegative().max(999999.99).multipleOf(0.01),
    }),
  )
  .min(1)
  .refine(
    (rows) =>
      rows[0].minRaw === 0 &&
      rows.every(
        (r, i) =>
          i === 0 ||
          (r.minRaw > rows[i - 1].minRaw && r.score >= rows[i - 1].score),
      ),
    'Bảng phải bắt đầu từ 0 và tăng dần.',
  );
export const scoringConfigSchema = z.strictObject({
  scale: z.enum(['IELTS', 'TOEIC', 'custom']),
  sections: z.record(z.string().min(1), table),
  overall: table.optional(),
});
export type ScoringConfig = z.infer<typeof scoringConfigSchema>;
export function convertScore(
  raw: number,
  table: ScoringConfig['sections'][string],
) {
  if (!Number.isFinite(raw) || raw < 0)
    throw new Error('Điểm thô không hợp lệ.');
  return [...table].reverse().find((row) => raw >= row.minRaw)?.score ?? null;
}
export function parseScoringConfig(value: unknown) {
  if (value && typeof value === 'object' && Object.keys(value).length === 0)
    return null;
  return scoringConfigSchema.parse(value);
}

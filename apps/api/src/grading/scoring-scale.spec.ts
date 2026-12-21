import { convertScore, scoringConfigSchema } from './scoring-scale.js';
const table = [
  { minRaw: 0, score: 0 },
  { minRaw: 5, score: 5.5 },
  { minRaw: 8, score: 7 },
];
it('converts using configured lower bounds', () => {
  expect(convertScore(4.99, table)).toBe(0);
  expect(convertScore(5, table)).toBe(5.5);
  expect(convertScore(10, table)).toBe(7);
});
it('rejects invalid or unsorted tables', () => {
  expect(
    scoringConfigSchema.safeParse({
      scale: 'IELTS',
      sections: { R: [table[1], table[0]] },
    }).success,
  ).toBe(false);
});
it('rejects invalid raw scores', () =>
  expect(() => convertScore(-1, table)).toThrow());

import { GradingService } from './grading.service.js';
const grading = new GradingService();
const base = {
  subtype: 'single' as const,
  choiceCount: 4,
  maxPoints: 2.5,
  key: { correctIndexes: [1] },
  answer: { type: 'choice', indexes: [1] },
};
it('awards full points for a correct single choice', () => {
  expect(grading.gradeChoice(base)).toEqual({
    isCorrect: true,
    awardedPoints: 2.5,
  });
});
it.each([
  null,
  { type: 'choice', indexes: [0] },
  { type: 'choice', indexes: [9] },
  { type: 'choice', indexes: [1, 2] },
])('awards zero for missing or incorrect answers %#', (answer) => {
  expect(grading.gradeChoice({ ...base, answer })).toEqual({
    isCorrect: false,
    awardedPoints: 0,
  });
});
it('compares multiple choices without considering order', () => {
  expect(
    grading.gradeChoice({
      ...base,
      subtype: 'multiple',
      key: { correctIndexes: [0, 2] },
      answer: { type: 'choice', indexes: [2, 0] },
    }),
  ).toEqual({ isCorrect: true, awardedPoints: 2.5 });
  expect(
    grading.gradeChoice({
      ...base,
      subtype: 'multiple',
      key: { correctIndexes: [0, 2] },
      answer: { type: 'choice', indexes: [0] },
    }).awardedPoints,
  ).toBe(0);
});
it.each([
  { correctIndexes: [] },
  { correctIndexes: [4] },
  { correctIndexes: [1, 1] },
  { acceptedAnswers: ['x'] },
])('rejects invalid answer keys %#', (key) => {
  expect(() => grading.gradeChoice({ ...base, key })).toThrow('Cấu hình');
});

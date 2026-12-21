import { GradingService } from './grading.service.js';
const service = new GradingService();
const base = {
  maxPoints: 3,
  key: { acceptedAnswers: ['New York', 'NYC'] },
  answer: { type: 'text', text: 'new york' },
};
it.each([' New   York ', 'NYC', 'nyc'])('accepts %s', (text) =>
  expect(
    service.gradeFillBlank({ ...base, answer: { type: 'text', text } }),
  ).toEqual({ isCorrect: true, awardedPoints: 3 }),
);
it('normalizes Unicode without removing accents', () => {
  const key = { acceptedAnswers: ['café'] };
  expect(
    service.gradeFillBlank({
      ...base,
      key,
      answer: { type: 'text', text: 'cafe\u0301' },
    }).isCorrect,
  ).toBe(true);
  expect(
    service.gradeFillBlank({
      ...base,
      key,
      answer: { type: 'text', text: 'cafe' },
    }).isCorrect,
  ).toBe(false);
});
it.each([
  null,
  { type: 'text', text: ' ' },
  { type: 'text', text: 'New Jersey' },
  { type: 'choice', indexes: [0] },
])('scores missing or wrong answers as zero %#', (answer) =>
  expect(service.gradeFillBlank({ ...base, answer })).toEqual({
    isCorrect: false,
    awardedPoints: 0,
  }),
);
it.each([
  { acceptedAnswers: [] },
  { acceptedAnswers: [' '] },
  { correctIndexes: [1] },
])('rejects invalid keys %#', (key) =>
  expect(() => service.gradeFillBlank({ ...base, key })).toThrow('Cấu hình'),
);

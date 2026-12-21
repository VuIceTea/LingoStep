import { GradingService } from './grading.service.js';
const service = new GradingService();
it('sums decimal points without floating point drift', () => {
  expect(
    service.summarizeSection([
      { maxPoints: 0.1, awardedPoints: 0.1, pending: false },
      { maxPoints: 0.2, awardedPoints: 0.2, pending: false },
      { maxPoints: 1, awardedPoints: null, pending: false },
    ]),
  ).toEqual({
    rawPoints: 0.3,
    maxPoints: 1.3,
    pendingCount: 0,
    complete: true,
  });
});
it('marks manual grading as pending', () => {
  expect(
    service.summarizeSection([
      { maxPoints: 2, awardedPoints: 1, pending: false },
      { maxPoints: 5, awardedPoints: null, pending: true },
    ]),
  ).toEqual({ rawPoints: 1, maxPoints: 7, pendingCount: 1, complete: false });
});
it('handles an empty section', () =>
  expect(service.summarizeSection([])).toEqual({
    rawPoints: 0,
    maxPoints: 0,
    pendingCount: 0,
    complete: true,
  }));
it.each([
  { maxPoints: 1, awardedPoints: 2, pending: false },
  { maxPoints: 1, awardedPoints: -1, pending: false },
  { maxPoints: 1, awardedPoints: 0.001, pending: false },
  { maxPoints: 1, awardedPoints: 1, pending: true },
])('rejects invalid scores %#', (row) =>
  expect(() => service.summarizeSection([row])).toThrow(),
);

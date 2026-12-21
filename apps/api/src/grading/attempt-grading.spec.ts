import { GradingService } from './grading.service.js';
const grading = new GradingService();
it('totals sections with weighted percentage', () => {
  expect(
    grading.summarizeAttempt([
      { rawPoints: 1, maxPoints: 2, pendingCount: 0, complete: true },
      { rawPoints: 7, maxPoints: 8, pendingCount: 0, complete: true },
    ]),
  ).toEqual({
    rawPoints: 8,
    maxPoints: 10,
    pendingCount: 0,
    complete: true,
    percentage: 80,
  });
});
it('keeps percentage pending until manual grading finishes', () => {
  expect(
    grading.summarizeAttempt([
      { rawPoints: 2, maxPoints: 5, pendingCount: 1, complete: false },
    ]),
  ).toMatchObject({
    rawPoints: 2,
    maxPoints: 5,
    complete: false,
    percentage: null,
  });
});
it('handles empty and decimal totals', () => {
  expect(grading.summarizeAttempt([]).percentage).toBeNull();
  expect(
    grading.summarizeAttempt([
      { rawPoints: 0.1, maxPoints: 0.2, pendingCount: 0, complete: true },
      { rawPoints: 0.2, maxPoints: 0.3, pendingCount: 0, complete: true },
    ]),
  ).toMatchObject({ rawPoints: 0.3, maxPoints: 0.5, percentage: 60 });
});
it('rejects inconsistent section scores', () =>
  expect(() =>
    grading.summarizeAttempt([
      { rawPoints: 3, maxPoints: 2, pendingCount: 0, complete: true },
    ]),
  ).toThrow());

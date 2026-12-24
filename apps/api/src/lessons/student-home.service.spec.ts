import { describe, it, expect } from 'vitest';
import { activitySummary, localDay } from './student-home.service.js';
import { goalSchema, minuteSchema } from './dto/student-home.dto.js';
describe('Student dashboard', () => {
  it('uses Vietnam midnight', () =>
    expect(localDay(new Date('2026-12-31T17:00:00Z'))).toBe('2027-01-01'));
  it('keeps yesterday streak until today ends', () =>
    expect(
      activitySummary('2026-12-28', ['2026-12-27', '2026-12-26', '2026-12-24']),
    ).toMatchObject({ streak: 2, days: [] }));
  it('counts today only once', () =>
    expect(
      activitySummary('2026-12-23', ['2026-12-23', '2026-12-23', '2026-12-22'])
        .streak,
    ).toBe(2));
  it('starts at zero', () =>
    expect(activitySummary('2026-12-23', []).streak).toBe(0));
  it('rejects custom elapsed time and unsupported goals', () => {
    expect(minuteSchema.safeParse({ minutes: 200 }).success).toBe(false);
    expect(goalSchema.safeParse({ minutes: 45 }).success).toBe(true);
    expect(goalSchema.safeParse({ minutes: 300 }).success).toBe(false);
  });
});

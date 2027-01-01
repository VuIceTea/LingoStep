import { expect, it } from 'vitest';
import { aggregate } from './support-report.js';
import { templateInput, adminInput } from './support.service.js';

const start = new Date('2026-12-31T17:00:00Z');
const row = {
  finished: start,
  agent: 'a',
  name: 'Mai',
  rating: 5,
  first: 8,
  duration: 15,
};

it('groups by resolver and Vietnamese calendar day, ignoring absent responses and ratings', () => {
  const result = aggregate(
    [
      row,
      {
        ...row,
        first: null,
        rating: null,
        duration: 25,
        finished: new Date('2027-01-01T16:59:59Z'),
      },
      {
        ...row,
        agent: 'b',
        rating: 1,
        finished: new Date('2027-01-01T17:00:00Z'),
      },
    ],
    start,
    7,
  );
  expect(result.points.slice(0, 2)).toEqual([
    { label: '01/01', count: 2 },
    { label: '02/01', count: 1 },
  ]);
  expect(result.team[0]).toMatchObject({
    count: 2,
    first: 8,
    duration: 20,
    score: 5,
  });
  expect(result.stars).toEqual([1, 0, 0, 0, 1]);
  expect(result.total.score).toBe(3);
});
it('keeps empty periods distinct from zero-minute responses', () => {
  const report = aggregate([], start, 30);
  expect(report.points).toHaveLength(5);
  expect(report.total).toEqual({
    count: 0,
    first: null,
    duration: null,
    score: null,
  });
});
it('validates template actions and excludes internal notes from usage', () => {
  const data = {
    action: 'create',
    title: 'Test',
    topic: 'Khác',
    body: 'Chào {tên}',
  };
  expect(templateInput.safeParse(data).success).toBe(true);
  for (const invalid of [
    { body: '  ' },
    { title: '' },
    { topic: 'invalid' },
    { uses: 1 },
    { action: 'edit' },
  ])
    expect(templateInput.safeParse({ ...data, ...invalid }).success).toBe(
      false,
    );
  const reply = {
    action: 'reply',
    body: 'Hello',
    id: 1,
    revision: 0,
    templates: [1],
  };
  expect(adminInput.safeParse(reply).success).toBe(true);
  expect(adminInput.safeParse({ ...reply, action: 'note' }).success).toBe(
    false,
  );
});

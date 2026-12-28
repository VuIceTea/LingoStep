import { it, expect } from 'vitest';
import { directory } from './discovery.service.js';
import { matchingSchema, discoveryQuery } from './dto/discovery.dto.js';
const row = {
  same_goal: false,
  same_course: false,
  same_level: false,
  id: '1',
  name: 'Đặng Hà Linh',
  avatar: null,
  following: true,
  show_title: true,
  selected: 1,
  xp: 1250,
  days: ['2026-12-27'],
  badges: ['fire'],
};
const run = (q: object, rows: Parameters<typeof directory>[0] = [row]) =>
  directory(rows, discoveryQuery.parse(q), '2026-12-28');
it('matches Vietnamese names, selected title, level and follow status', () => {
  expect(
    run({ q: 'dang ha', tier: 1, level: 2, follow: 2 }).items[0],
  ).toMatchObject({ days: 1, level: 5, tier: 1 });
  expect(run({ follow: 1 }).total).toBe(0);
});
it('keeps hidden fields out of filters, results and sorting', () => {
  const hidden = { ...row, show_title: false, days: null, badges: null };
  expect(run({ level: 2 }, [hidden]).total).toBe(0);
  expect(
    run({ sort: 1 }, [hidden, { ...row, id: '2', xp: 10 }]).items[1],
  ).toMatchObject({
    xp: null,
    days: null,
    level: null,
    tier: null,
    badges: null,
  });
});
it('sorts before pagination', () => {
  expect(
    run(
      { sort: 1, page: 2 },
      Array.from({ length: 10 }, (_, i) => ({ ...row, id: String(i), xp: i })),
    ).items.map((p) => p.xp),
  ).toEqual([0]);
});
it('rejects unsupported filters', () => {
  expect(discoveryQuery.safeParse({ sort: 5 }).success).toBe(false);
});

it('prioritizes shared criteria before pagination and keeps XP sorting independent', () => {
  const match = {
    ...row,
    id: 'best',
    same_goal: true,
    same_course: true,
    same_level: true,
    xp: 0,
  };
  const rows = [
    ...Array.from({ length: 10 }, (_, i) => ({
      ...row,
      id: String(i),
      following: false,
      same_goal: true,
    })),
    match,
  ];
  expect(run({}, rows).items[0]).toMatchObject({
    id: 'best',
    matches: ['goal', 'course', 'level'],
  });
  expect(run({ sort: 1 }, rows).items[0].xp).toBe(1250);
  expect(run({}, [row]).items[0].matches).toEqual([]);
});
it('requires explicit consent setting and validates CEFR and goal', () => {
  const valid = {
    learning_goal: 'ielts',
    english_level: 'B2',
    share_matching: false,
  };
  expect(matchingSchema.parse(valid)).toEqual(valid);
  for (const change of [
    { english_level: 'XP' },
    { learning_goal: 'other' },
    { share_matching: undefined },
    { id: 'other' },
  ])
    expect(matchingSchema.safeParse({ ...valid, ...change }).success).toBe(
      false,
    );
});

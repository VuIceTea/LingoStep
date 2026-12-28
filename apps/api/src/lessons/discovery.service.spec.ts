import { it, expect } from 'vitest';
import { directory } from './discovery.service.js';
import { discoveryQuery } from './dto/discovery.dto.js';
const row = {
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

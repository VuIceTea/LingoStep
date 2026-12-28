import { expect, it } from 'vitest';
import { quests } from './quest.service.js';

it('keeps review and practice progress independent', () => {
  expect(quests(4, 5, 3, 2).map(q => q.done)).toEqual([false, true, true, false]);
});
it('caps completed counters and rewards', () => {
  const list = quests(10, 20, 6, 7);
  expect(list.map(q => q.count)).toEqual([5, 5, 3, 3]);
  expect(list.filter(q => q.done).reduce((sum, q) => sum + q.reward, 0)).toBe(60);
});
it('starts with no completed quests', () => {
  expect(quests(0, 0, 0, 0).some(q => q.done)).toBe(false);
});

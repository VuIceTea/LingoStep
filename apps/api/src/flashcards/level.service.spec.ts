import { expect, it } from 'vitest';
import { levelAt, titleAt } from './level.service.js';

it.each([
  [0, 1, 0, 100],
  [99, 1, 99, 1],
  [100, 2, 0, 200],
  [299, 2, 199, 1],
  [300, 3, 0, 300],
  [605, 4, 5, 395],
])('calculates progress at %i XP', (xp, level, earned, remaining) => {
  expect(levelAt(xp)).toEqual({ xp, level, earned, remaining, required: earned + remaining });
});

it.each([1, 3, 5, 10, 15, 20])('unlocks the title at level %i', (level) => {
  const current = titleAt(level);
  if (level > 1) {
    expect(titleAt(level - 1).next).toEqual({ level, name: current.name });
  }
  expect(titleAt(level + 1)).toEqual(current);
});
it('keeps the highest title beyond level 20', () => {
  expect(titleAt(100)).toEqual({ name: 'Huyền thoại', tier: 6, next: null });
});

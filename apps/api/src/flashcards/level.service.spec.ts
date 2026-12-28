import { expect, it } from 'vitest';
import { levelAt } from './level.service.js';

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

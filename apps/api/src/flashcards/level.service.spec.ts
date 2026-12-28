import { expect, it, vi } from 'vitest';
import { levelAt, titleAt, titleCollection, unlockTitles } from './level.service.js';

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

it.each([[1, 1], [4, 2], [5, 3], [19, 5], [25, 6]])('lists unlocked titles at level %i', (level, count) => {
  const all = titleCollection(level);
  expect(all).toHaveLength(6);
  const earned = all.filter(t => t.unlocked);
  expect(earned).toHaveLength(count);
  expect(earned.at(-1)?.name).toBe(titleAt(level).name);
});

it('notifies only for newly persisted thresholds, even across a level jump', async () => {
  const createManyAndReturn = vi.fn().mockResolvedValue([{ day_key: '5' }]);
  const tx = { notification: { createManyAndReturn } } as unknown as Parameters<typeof unlockTitles>[0];
  expect(await unlockTitles(tx, 'learner', 3, 4)).toEqual([]);
  expect(createManyAndReturn).not.toHaveBeenCalled();
  const fresh = await unlockTitles(tx, 'learner', 2, 5);
  expect(fresh.map(t => t.level)).toEqual([5]);
  expect(createManyAndReturn).toHaveBeenCalledWith(expect.objectContaining({
    skipDuplicates: true,
    data: ['3','5'].map(day_key => expect.objectContaining({
      user_id: 'learner', type: 'learner_title', day_key,
    })),
  }));
});

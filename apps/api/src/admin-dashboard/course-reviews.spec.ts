import { it, expect } from 'vitest';
import { stats, submission, moderation } from './course-reviews.service.js';
it('only includes visible reviews in the distribution and excludes hidden ones from the queue', () => {
  const item = { status: 'visible', stars: 5, reply: null };
  expect(
    stats([
      item,
      { ...item, stars: 4, reply: 'Thanks' },
      { ...item, status: 'pending' },
      { ...item, status: 'hidden' },
    ]),
  ).toEqual({
    count: 2,
    total: 4,
    pending: 1,
    unanswered: 2,
    stars: [1, 1, 0, 0, 0],
    average: 4.5,
  });
  expect(stats([]).average).toBeNull();
});
it('requires valid scores and prevents students from setting moderation fields', () => {
  const input = {
    courseId: '6cf94806-d198-45e3-8249-b28c41e84997',
    body: 'Great',
    stars: 5,
  };
  expect(submission.safeParse(input).success).toBe(true);
  for (const bad of [
    { stars: 0 },
    { stars: 6 },
    { stars: 2.5 },
    { status: 'visible' },
    { reply: 'x' },
    { body: '   ' },
  ])
    expect(submission.safeParse({ ...input, ...bad }).success).toBe(false);
});
it('requires a revision and nonblank reply', () => {
  const data = { id: 1, action: 'reply', reply: 'Thanks' };
  expect(moderation.safeParse(data).success).toBe(false);
  expect(moderation.safeParse({ ...data, revision: 0 }).success).toBe(true);
  expect(
    moderation.safeParse({ ...data, revision: 0, reply: '  ' }).success,
  ).toBe(false);
});

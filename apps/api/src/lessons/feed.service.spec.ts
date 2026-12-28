import { FeedService } from './feed.service.js';
import { expect, it, vi } from 'vitest';
import {
  cheerSchema,
  feedQuery,
  commentSchema,
  commentQuery,
} from './dto/feed.dto.js';

it('defaults to all events on page one', () => {
  expect(feedQuery.parse({})).toEqual({ kind: 'all', page: 1 });
});
it.each([
  { page: 0 },
  { owner: 'abc' },
  { kind: 'private' },
  { user_id: 'other' },
])('rejects %o', (input) => {
  expect(feedQuery.safeParse(input).success).toBe(false);
});
it('accepts an event key but never a client supplied actor or count', () => {
  const body = {
    owner: '1b2cc2a4-cc0d-43c4-b392-8dc44e23cf50',
    key: 'badge:fire',
    active: true,
  };
  expect(cheerSchema.safeParse(body).success).toBe(true);
  expect(cheerSchema.safeParse({ ...body, cheers: 50 }).success).toBe(false);
  expect(cheerSchema.safeParse({ ...body, actor: 'other' }).success).toBe(
    false,
  );
});

it.each([
  [true, 1, 1],
  [true, 0, 0],
  [false, 0, 0],
] as const)(
  'cheer active=%s inserted=%i notifies %i time(s)',
  async (active, count, expected) => {
    const notify = vi.fn();
    const tx = {
      $queryRaw: async () => [{ kind: 'level', label: '3' }],
      user: { findUniqueOrThrow: async () => ({ display_name: 'Mai' }) },
      feedCheer: {
        createMany: async () => ({ count }),
        deleteMany: vi.fn(),
        count: async () => Number(active),
      },
      notification: { createMany: notify },
    };
    const feed = new FeedService({
      $transaction: (fn: (db: typeof tx) => unknown) => fn(tx),
    } as never);
    await feed.cheer('viewer', { owner: 'author', key: 'level:3', active });
    expect(notify).toHaveBeenCalledTimes(expected);
    if (expected)
      expect(notify).toHaveBeenCalledWith({
        skipDuplicates: true,
        data: [
          expect.objectContaining({
            user_id: 'author',
            type: 'feed_cheer',
            day_key: 'viewer:level:3',
          }),
        ],
      });
  },
);

const thread = {
  owner: '1b2cc2a4-cc0d-43c4-b392-8dc44e23cf50',
  key: 'badge:leaf',
};
it.each([
  { body: '  ' },
  { body: 'x'.repeat(1001) },
  { body: 'ok', parentId: 'oops' },
  { body: 'ok', author_id: 'other' },
])('rejects invalid comment %#', (input) => {
  expect(commentSchema.safeParse({ ...thread, ...input }).success).toBe(false);
});
it('trims comments and defaults to the newest page', () => {
  expect(commentSchema.parse({ ...thread, body: '  Tuyệt!  ' }).body).toBe(
    'Tuyệt!',
  );
  expect(commentQuery.parse(thread).page).toBe(1);
});

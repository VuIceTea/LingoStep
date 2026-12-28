import { expect, it } from 'vitest';
import { cheerSchema, feedQuery } from './dto/feed.dto.js';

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

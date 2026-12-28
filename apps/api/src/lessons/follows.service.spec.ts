import { it, expect } from 'vitest';
import { FollowsService } from './follows.service.js';
import { followsQuery } from './dto/follows.dto.js';

it('rejects self follows before writing', async () => {
  await expect(new FollowsService({} as never).change('me','me',true)).rejects.toThrow('tự theo dõi');
});
it.each([{ tab: 'other' }, { tab: 'followers', page: 0 }, { tab: 'following', user: 'other' }])('rejects invalid list input %o', query => {
  expect(followsQuery.safeParse(query).success).toBe(false);
});
it('defaults to the first page', () => {
  expect(followsQuery.parse({ tab: 'followers' }).page).toBe(1);
});

import { it, expect } from 'vitest';
import { checkSelf } from './admin-users.service.js';
import { listSchema, updateSchema, addSchema } from './dto/users.dto.js';
it('prevents self lock and demotion', () => {
  expect(() =>
    checkSelf('x', 'x', { action: 'lock', reason: 'test' }),
  ).toThrow();
  expect(() =>
    checkSelf('x', 'x', { action: 'roles', roles: ['teacher'] }),
  ).toThrow();
  expect(() =>
    checkSelf('x', 'y', { action: 'roles', roles: ['teacher'] }),
  ).not.toThrow();
});
it.each([
  { action: 'lock', reason: ' ' },
  { action: 'roles', roles: [] },
  { action: 'roles', roles: ['root'] },
  {
    action: 'edit',
    email: 'x@example.com',
    displayName: 'Name',
    verified: true,
  },
])('rejects invalid updates %o', (input) =>
  expect(updateSchema.safeParse(input).success).toBe(false),
);
it('limits list and normalizes signups', () => {
  expect(listSchema.safeParse({ page: 0 }).success).toBe(false);
  expect(listSchema.safeParse({ size: 501 }).success).toBe(false);
  expect(
    addSchema.parse({
      email: ' A@example.com ',
      displayName: ' User ',
      password: 'password-test',
      roles: ['student'],
    }).email,
  ).toBe('a@example.com');
});

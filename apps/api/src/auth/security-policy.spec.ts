import { expect, it, vi } from 'vitest';
import {
  differences,
  mandatory,
  policyInput,
  inspectLogin,
  securityEvents,
} from './security-policy.controller.js';
const rule = {
  roles: ['teacher'],
  threshold: 3,
  device: true,
  ip: true,
  failures: true,
};
const info = {
  device: 'Chrome · Windows',
  login_ip: '192.0.2.1',
  device_type: 'pc',
  login_method: 'password',
};
const db = {
  securityPolicy: { findUniqueOrThrow: async () => rule },
  user: {
    findUnique: async () => ({
      email: 'demo@example.invalid',
      roles: [{ role: 'teacher' }],
    }),
  },
  adminLoginFailure: { create: vi.fn(), count: vi.fn() },
};
it('matches any assigned role and rejects unsupported policies', async () => {
  expect(
    await mandatory(db as never, [{ role: 'student' }, { role: 'teacher' }]),
  ).toBe(true);
  expect(await mandatory(db as never, [{ role: 'student' }])).toBe(false);
  expect(
    policyInput.safeParse({ ...rule, password: 'x', threshold: 0 }).success,
  ).toBe(false);
  expect(
    policyInput.safeParse({ ...rule, password: 'x', roles: ['owner'] }).success,
  ).toBe(false);
});
it('distinguishes new IP and browser from first login and missing data', () => {
  expect(differences(rule, info, [])).toEqual([]);
  expect(differences(rule, info, [{ device: null, login_ip: null }])).toEqual(
    [],
  );
  expect(differences(rule, info, [info])).toEqual([]);
  expect(
    differences(rule, info, [{ login_ip: '192.0.2.2', device: 'Safari' }]),
  ).toHaveLength(2);
  expect(
    differences({ ...rule, device: false }, info, [
      { login_ip: '192.0.2.2', device: 'Safari' },
    ]),
  ).toEqual(['IP mới']);
});
it('emits one notice when crossing the failure threshold', async () => {
  const notify = vi.fn();
  securityEvents.on('notice', notify);
  try {
    for (const count of [2, 3, 4]) {
      db.adminLoginFailure.count.mockResolvedValue(count);
      await inspectLogin(db as never, 'test', info, true);
    }
    expect(notify).toHaveBeenCalledTimes(1);
  } finally {
    securityEvents.off('notice', notify);
  }
});

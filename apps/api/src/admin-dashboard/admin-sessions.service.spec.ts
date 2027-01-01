import { it, expect, vi } from 'vitest';
import { AdminSessionsService } from './admin-sessions.service.js';
import { loginInfo } from '../auth/login-context.js';
const me = {
  id: 'admin',
  sessionKey: 'mine',
  roles: ['admin'],
  email: '',
  displayName: '',
  emailVerified: true,
};
it('limits bulk logout to other sessions of this administrator', async () => {
  const updateMany = vi.fn().mockResolvedValue({ count: 2 });
  const service = new AdminSessionsService({
    session: { updateMany },
  } as never);
  await expect(service.revoke(me, 'others')).resolves.toEqual({ count: 2 });
  expect(updateMany.mock.calls[0][0].where).toMatchObject({
    user_id: me.id,
    user: { roles: { some: { role: 'admin' } } },
    session_key: { not: 'mine' },
    revoked_at: null,
  });
  await expect(
    service.revoke({ ...me, sessionKey: undefined }, 'others'),
  ).rejects.toThrow();
  expect(updateMany).toHaveBeenCalledTimes(1);
});
it('identifies phones and ignores forwarded IP from a remote peer', () => {
  vi.stubEnv('TRUST_WEB_CLIENT_IP', 'true');
  try {
    const info = loginInfo(
      {
        get: (k: string) =>
          k === 'user-agent' ? 'iPhone Mobile Safari' : '192.0.2.8',
        socket: { remoteAddress: '::ffff:192.0.2.1' },
      } as never,
      'password',
    );
    expect(info).toMatchObject({
      device_type: 'phone',
      login_ip: '192.0.2.1',
      device: 'Safari · iOS',
    });
  } finally {
    vi.unstubAllEnvs();
  }
});

import { afterEach, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { loginContext } from './login-context.js';
import {
  rememberDevice,
  recognized,
  TrustedDevicesController,
} from './trusted-devices.controller.js';
const info = {
  device: 'Chrome · Windows',
  device_type: 'pc',
  login_ip: '192.0.2.5',
  login_method: 'password',
};
afterEach(() => vi.useRealTimers());
it('keeps the token out of storage and limits trust to a fixed 30 days', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const create = vi.fn(),
    updateMany = vi.fn().mockResolvedValue({ count: 1 });
  const db = {
    trustedDevice: { create, deleteMany: vi.fn(), updateMany },
    $transaction: vi.fn(),
  } as unknown as PrismaService;
  const token = await rememberDevice(db, 'abc', info);
  const data = create.mock.calls[0][0].data;
  expect(data.digest).not.toBe(token);
  expect(data.expires_at.getTime() - Date.now()).toBe(2592000000);
  await loginContext.run(info, async () => {
    expect(await recognized(db, 'abc')).toBe(false);
    expect(updateMany).not.toHaveBeenCalled();
    expect(await recognized(db, 'abc', token)).toBe(true);
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        digest: data.digest,
        device: info.device,
        kind: info.device_type,
        user_id: 'abc',
        expires_at: { gt: new Date() },
      },
      data: { used_at: new Date(), ip: info.login_ip },
    });
  });
});
it('scopes revocation to the authenticated account and never lists token digests', async () => {
  const deleteMany = vi.fn(),
    findMany = vi
      .fn()
      .mockResolvedValue([{ user_id: 'a', id: 'test', digest: 'private' }]);
  const ctrl = new TrustedDevicesController({
      trustedDevice: { findMany, deleteMany },
    } as never),
    me = { id: 'a' } as never;
  expect(await ctrl.list(me, { get: () => undefined } as never)).toEqual([
    { id: 'test', current: false },
  ]);
  await ctrl.forget(me, { id: 'all' });
  expect(deleteMany).toHaveBeenCalledWith({ where: { user_id: 'a' } });
  await ctrl.forget(me, { id: 'one' });
  expect(deleteMany).toHaveBeenCalledWith({
    where: { user_id: 'a', id: 'one' },
  });
});

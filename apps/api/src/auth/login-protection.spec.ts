import { it, expect, vi } from 'vitest';
import {
  canonical,
  LoginIpGuard,
  checkLock,
  failedLogin,
  completeLogin,
} from './login-protection.js';
import type { PrismaService } from '../prisma/prisma.service.js';
it('normalizes equivalent IPs and rejects invalid addresses', () => {
  expect(canonical('::ffff:c000:0201')).toBe('192.0.2.1');
  expect(canonical('2001:0db8::0001')).toBe('2001:db8::1');
  expect(() => canonical('not-an-ip')).toThrow();
});
it('blocks the normalized peer address', async () => {
  const findUnique = vi.fn().mockResolvedValue({ ip: '192.0.2.1' });
  const guard = new LoginIpGuard({ blockedIp: { findUnique } } as never);
  await expect(
    guard.canActivate({
      switchToHttp: () => ({
        getRequest: () => ({
          socket: { remoteAddress: '::ffff:c000:201' },
          get: () => undefined,
        }),
      }),
    } as never),
  ).rejects.toMatchObject({ status: 403 });
  expect(findUnique).toHaveBeenCalledWith({ where: { ip: '192.0.2.1' } });
});
it('counts recent failures, does not extend locks, clears on success', async () => {
  let lock: { attempts: Date[]; until: Date | null } | null = {
    attempts: [new Date(Date.now() - 601000)],
    until: null,
  };
  const tx = {
    $queryRaw: vi.fn(),
    user: {
      findUniqueOrThrow: async () => ({ email: 'demo@example.invalid' }),
    },
    securityPolicy: {
      findUniqueOrThrow: async () => ({ lockThreshold: 3, lockMinutes: 15 }),
    },
    loginLock: {
      findUnique: async () => lock,
      upsert: async ({ update }: { update: typeof lock }) => {
        lock = update;
      },
      deleteMany: async () => {
        lock = null;
      },
    },
  };
  const db = {
    ...tx,
    $transaction: (run: (t: typeof tx) => unknown) => run(tx),
  } as unknown as PrismaService;
  const fail = () => failedLogin(db, 'id', null);
  await fail();
  await fail();
  await checkLock(db, 'id');
  await fail();
  await expect(completeLogin(db, 'id')).rejects.toMatchObject({ status: 423 });
  const end = lock.until;
  await fail();
  expect(lock.until).toBe(end);
  lock.until = new Date(Date.now() - 1);
  await completeLogin(db, 'id');
  expect(lock).toBeNull();
});

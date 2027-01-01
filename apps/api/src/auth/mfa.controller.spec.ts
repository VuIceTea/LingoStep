import { it, expect, vi, afterEach } from 'vitest';
import { MfaController, challenge } from './mfa.controller.js';
import { TOTP } from 'otpauth';
import type { Request } from 'express';
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});
it('requires a session-bound setup and rejects used TOTP and recovery codes', async () => {
  vi.stubEnv('MFA_KEY', 'ab'.repeat(32));
  vi.useFakeTimers({ toFake: ['Date'] });
  const me = {
    id: 'id',
    sessionKey: 'key',
    email: 'admin@example.test',
    roles: ['admin'],
    emailVerified: true,
    displayName: 'test',
  };
  let mfa: Record<string, unknown> | undefined;
  const db = {trustedDevice:{deleteMany:vi.fn()},loginLock:{findUnique:async()=>null},
    user: {findUnique:async()=>null, findUniqueOrThrow: async () => ({ password_hash: 'hash', mfa }) },
    adminMfa: {
      create: ({ data }: { data: Record<string, unknown> }) => {
        mfa = { attempts: 0, until: new Date(), ...data };
      },
      findFirst: async () => mfa,
      updateMany: ({ data }: { data: Record<string, unknown> }) => {
        mfa = { ...mfa, ...data };
        return { count: 1 };
      },
    },
    session: { updateMany: vi.fn() },
    adminLoginFailure: { create: vi.fn() },
    $transaction: vi.fn(),
  };
  const issue = vi.fn().mockResolvedValue(true),
    controller = new MfaController(
      db as never,
      { verify: async () => true } as never,
      { issue } as never,
    );
  const pair = (await controller.configure(me, {
    action: 'setup',
    password: 'mock',
  })) as { ticket: string; secret: string };
  const otp = new TOTP({ secret: pair.secret }),
    input = {
      action: 'enable' as const,
      ticket: pair.ticket,
      code: otp.generate(),
    };
  await expect(
    controller.configure({ ...me, sessionKey: 'other' }, input),
  ).rejects.toThrow();
  const { codes } = (await controller.configure(me, input)) as {
    codes: string[];
  };
  expect(JSON.stringify(mfa)).not.toContain(codes[0]);
  expect(JSON.stringify(mfa)).not.toContain(pair.secret);
  const verify = (code: string) =>
    controller.verify(
      {
        ...challenge(me.id, mfa as { step: number; secret: string }, 'google'),
        code,
      },
      { get: () => '', socket: {} } as unknown as Request,
    );
  await expect(verify(input.code)).rejects.toThrow();
  expect(issue).not.toHaveBeenCalled();
  vi.setSystemTime(Date.now() + 30000);
  await verify(otp.generate());
  await verify(codes[0]);
  await expect(verify(codes[0])).rejects.toThrow();
  expect(issue).toHaveBeenCalledTimes(2);
});

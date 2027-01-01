import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { SocialService } from './social.service.js';
import type { Provider } from './dto/social-login.dto.js';
import { Role } from '../common/enums/role.enum.js';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
function setup(provider: Provider, profile: Record<string, unknown>) {
  vi.stubEnv(provider.toUpperCase() + '_CLIENT_ID', 'app');
  vi.stubEnv(provider.toUpperCase() + '_CLIENT_SECRET', 'test-secret');
  const http = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ access_token: 'mock' }))
    .mockResolvedValueOnce(Response.json(profile));
  vi.stubGlobal('fetch', http);
  const issue = vi.fn().mockResolvedValue({ accessToken: 'example' }),
    create = vi.fn().mockResolvedValue({ id: 'student', roles:[{role:'student'}], status: 'active' }),
    findUnique = vi.fn().mockResolvedValue(null);
  const deps = [
    { loginLock:{findUnique:async()=>null},securityPolicy:{findUniqueOrThrow:async()=>({roles:[]})},user: { create }, socialIdentity: { findUnique } },
    { hash: vi.fn().mockResolvedValue('hashed') },
    { issue },
  ] as unknown as ConstructorParameters<typeof SocialService>;
  const service = new SocialService(...deps);
  return {
    create,
    issue,
    findUnique,
    http,
    run: () =>
      service.exchange({ provider, code: 'test', verifier: 'a'.repeat(43) }),
  };
}
describe('Social sign-in', () => {
  it.each(['google', 'facebook'] as const)(
    'creates a student from %s',
    async (provider) => {
      const google = provider === 'google';
      const { run, create, issue, http } = setup(provider, {
        [google ? 'sub' : 'id']: '42',
        email: 'Test@example.com',
        email_verified: true,
      });
      await run();
      const data = create.mock.calls[0][0].data;
      expect(data).toMatchObject({
        email: 'test@example.com',
        password_hash: 'hashed',
        roles: { create: { role: Role.STUDENT } },
        socialIdentities: { create: { provider, subject: '42' } },
      });
      expect(data.email_verified_at).toEqual(google ? expect.any(Date) : null);
      expect(http.mock.calls[0][1].body.has('code_verifier')).toBe(google);
      expect(issue).toHaveBeenCalledWith('student', {
        method: provider,
        claims: { sessionKey: expect.any(String) },
      });
    },
  );
  it('recognizes an existing Facebook identity without email', async () => {
    const { run, create, findUnique, issue } = setup('facebook', { id: '42' });
    findUnique.mockResolvedValue({ user: { id: 'known', roles:[], status: 'active' } });
    await run();
    expect(issue).toHaveBeenCalledWith('known', expect.anything());
    expect(create).not.toHaveBeenCalled();
  });
  it('requires 2FA before issuing a social session',async()=>{
    vi.stubEnv('MFA_KEY','ac'.repeat(32));
    const {run,issue,findUnique}=setup('google',{sub:'42'});
    findUnique.mockResolvedValue({user:{id:'known',status:'active',mfa:{secret:'opaque',step:1}}});
    await expect(run()).resolves.toMatchObject({challenge:expect.any(String)});
    expect(issue).not.toHaveBeenCalled();
  });
  it('rejects a disabled account', async () => {
    const { run, issue, findUnique } = setup('google', { sub: '42' });
    findUnique.mockResolvedValue({ user: { id: 'known', status: 'disabled' } });
    await expect(run()).rejects.toThrow(UnauthorizedException);
    expect(issue).not.toHaveBeenCalled();
  });
  it('rejects unverified Google signups', async () => {
    const { run, create } = setup('google', {
      sub: '42',
      email: 'guest@example.com',
      email_verified: false,
    });
    await expect(run()).rejects.toThrow(UnauthorizedException);
    expect(create).not.toHaveBeenCalled();
  });
  it('does not merge by email', async () => {
    const { run, issue, create } = setup('facebook', {
      id: '42',
      email: 'owner@example.com',
    });
    create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(run()).rejects.toThrow(ConflictException);
    expect(issue).not.toHaveBeenCalled();
  });
});

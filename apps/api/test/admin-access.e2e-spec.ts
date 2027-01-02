import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { TokenService } from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { httpFixture, securityFixture } from './fixtures.js';

describe('Admin navigation and permissions', () => {
  let app: INestApplication;
  const tokens = new Map<string, string>();
  const users = ['student', 'teacher', 'admin'].map((role) => ({
    id: randomUUID(),
    display_name: role,
    roles: [{ role }],
  }));
  const db = {
    ...securityFixture(),
    user: {
      findFirst: async ({ where }: { where: { id: string } }) =>
        users.find((u) => u.id === where.id) ?? null,
    },
    permissionRevision: {
      findFirst: async () => ({
        grants: { admin: ['dashboard'], teacher: [], student: [] },
      }),
    },
    $transaction: async (work: (tx: object) => Promise<unknown>) =>
      work({
        session: { upsert: async () => ({ id: randomUUID() }) },
        refreshToken: { create: async () => ({}) },
      }),
    $queryRaw: async () => [],
  };
  beforeAll(async () => {
    const module = await httpFixture(
      Test.createTestingModule({ imports: [AppModule] }),
    )
      .overrideProvider(PrismaService)
      .useValue(db)
      .compile();
    app = module.createNestApplication();
    await app.init();
    for (const user of users) {
      const token = await app
        .get(TokenService)
        .issue(user.id, {
          method: 'password',
          claims: { sessionKey: randomUUID() },
        });
      tokens.set(user.display_name, token.accessToken);
    }
  });
  afterAll(async () => {
    await app?.close();
  });
  const get = (path: string) =>
    request(app.getHttpServer()).get('/admin/' + path);
  it.each([
    'audit',
    'audit/excel',
    'backups',
    'storage',
    'sessions',
    'monitor/preferences',
    'monitor/security',
    'emails',
    'orders',
    'support',
    'permissions',
  ])('requires an explicit grant for %s', async (path) => {
    await get(path).expect(401);
    for (const token of tokens.values())
      await get(path).auth(token, { type: 'bearer' }).expect(403);
  });
  it('restricts navigation to granted sections', async () => {
    for (const role of ['student', 'teacher'])
      await get('dashboard/navigation')
        .auth(tokens.get(role)!, { type: 'bearer' })
        .expect(403);
    const { body } = await get('dashboard/navigation?search=1')
      .auth(tokens.get('admin')!, { type: 'bearer' })
      .expect(200);
    expect(body).toEqual({
      name: 'admin',
      adminSections: [0, 16, 22],
      pending: 0,
      events: [],
      top: [],
    });
  });
});

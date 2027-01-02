import { httpFixture, securityFixture } from './fixtures.js';
import { randomUUID } from 'node:crypto';
import { TokenService } from '@nestjs/authentication';
import {
  type INestApplication,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { Role } from '../src/common/enums/role.enum.js';
import { setupSwagger } from '../src/config/swagger.config.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Enrollments (e2e)', () => {
  let app: INestApplication<App>;
  const url = '/api/v1/enrollments';
  const courseId = randomUUID(),
    id = randomUUID();
  const cancelUrl = url + '/' + courseId,
    accessUrl = cancelUrl + '/access';
  const course = { id: courseId, title: 'TOEIC 750', slug: 'toeic-750' };
  const accounts = [Role.STUDENT, Role.STUDENT, Role.ADMIN].map((role, i) => ({
    id: randomUUID(),
    roles: [{ role }],
    email: i + '@example.com',
    display_name: role,
    email_verified_at: null,
    status: 'active',
  }));
  let student: string, other: string, admin: string;
  const enrollment = {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    findFirst: vi.fn(),
    updateMany: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  };
  const prisma = {
    enrollment,
    course: { findUnique: vi.fn() },
    user: {
      findFirst: async ({ where }: { where: { id: string; status: string } }) =>
        accounts.find((a) => a.id === where.id && a.status === where.status) ??
        null,
    },
    $transaction: vi.fn(),
  };
  const record = {
    id,
    course_id: courseId,
    course,
    status: 'active',
    completed_at: null,
    enrolled_at: '2026-12-19T00:00:00.000Z',
  };
  beforeAll(async () => {
    prisma.$transaction.mockImplementation(async (work) =>
      work({
        session: { upsert: async () => ({ id: randomUUID() }) },
        refreshToken: { create: async () => ({}) },
      }),
    );
    const module = await httpFixture(Test.createTestingModule({ imports: [AppModule] }))
      .overrideProvider(PrismaService)
      .useValue(Object.assign(prisma, securityFixture(), { permissionRevision: { findFirst: async () => null } }))
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    setupSwagger(app);
    await app.init();
    const tokens = app.get(TokenService);
    [student, other, admin] = await Promise.all(
      accounts.map(
        async (a) =>
          'Bearer ' +
          (await tokens.issue(a.id, { method: 'password', claims: { sessionKey: randomUUID() } })).accessToken,
      ),
    );
  });
  afterAll(async () => {
    await app?.close();
  });
  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (work) =>
      Array.isArray(work) ? Promise.all(work) : work(prisma),
    );
    prisma.course.findUnique.mockResolvedValue(course);
    enrollment.findUnique.mockResolvedValue(null);
  });
  function client() {
    return request(app.getHttpServer());
  }
  function join() {
    return client().post(url).set('Authorization', student).send({ courseId });
  }
  it.each([
    ['post', url],
    ['get', url],
    ['get', accessUrl],
    ['delete', cancelUrl],
  ] as const)('protects %s %s', async (method, path) => {
    await client()[method](path).expect(401);
    await client()[method](path).set('Authorization', admin).expect(403);
  });
  it.each([
    { courseId: 'bad' },
    { courseId, userId: accounts[1].id },
    { courseId, status: 'completed' },
    {},
  ])('rejects invalid enrollment %j', async (body) => {
    await client()
      .post(url)
      .set('Authorization', student)
      .send(body)
      .expect(400);
    expect(prisma.course.findUnique).not.toHaveBeenCalled();
  });
  it('enrolls the signed-in student and rejects duplicate registration', async () => {
    enrollment.create.mockResolvedValue(record);
    await join().expect(201, record);
    expect(enrollment.create.mock.calls[0][0].data.user_id).toBe(
      accounts[0].id,
    );
    enrollment.findUnique.mockResolvedValue(record);
    await join().expect(409);
    expect(enrollment.create).toHaveBeenCalledTimes(1);
  });
  it('returns 404 when a course is not open for enrollment', async () => {
    prisma.course.findUnique.mockResolvedValue(null);
    await join().expect(404);
    expect(enrollment.create).not.toHaveBeenCalled();
  });
  it('returns accessible courses for the current student only', async () => {
    enrollment.findMany.mockResolvedValue([record]);
    enrollment.count.mockResolvedValue(1);
    await client()
      .get(url)
      .set('Authorization', student)
      .expect(200, {
        data: [record],
        meta: {
          page: 1,
          limit: 20,
          total: 1,
          totalPages: 1,
          hasNextPage: false,
          hasPreviousPage: false,
        },
      });
    expect(enrollment.findMany.mock.calls[0][0].where.user_id).toBe(
      accounts[0].id,
    );
  });
  it.each([{ limit: 101 }, { page: 0 }, { userId: accounts[1].id }])(
    'rejects invalid filters %j',
    async (query) => {
      await client()
        .get(url)
        .query(query)
        .set('Authorization', student)
        .expect(400);
    },
  );
  it('isolates access and cancellation between accounts', async () => {
    enrollment.findFirst.mockImplementation(async ({ where }) =>
      where.user_id === accounts[0].id ? { id } : null,
    );
    enrollment.updateMany.mockImplementation(async ({ where }) => ({
      count: where.user_id === accounts[0].id ? 1 : 0,
    }));
    await client()
      .get(accessUrl)
      .set('Authorization', other)
      .expect(200, { hasAccess: false });
    await client().delete(cancelUrl).set('Authorization', other).expect(404);
    await client()
      .get(accessUrl)
      .set('Authorization', student)
      .expect(200, { hasAccess: true });
  });
  it('cancels without deleting and reuses the original enrollment ID', async () => {
    enrollment.updateMany.mockResolvedValue({ count: 1 });
    await client().delete(cancelUrl).set('Authorization', student).expect(204);
    enrollment.findFirst.mockResolvedValue(null);
    await client()
      .get(accessUrl)
      .set('Authorization', student)
      .expect(200, { hasAccess: false });
    enrollment.findUnique.mockResolvedValue({ id, status: 'cancelled' });
    enrollment.update.mockResolvedValue(record);
    await join().expect(201, record);
    expect(enrollment.update.mock.calls[0][0].where.id).toBe(id);
    expect(enrollment.create).not.toHaveBeenCalled();
  });
  it('rejects invalid course UUIDs', async () => {
    await client()
      .get(url + '/bad/access')
      .set('Authorization', student)
      .expect(400);
    await client()
      .delete(url + '/bad')
      .set('Authorization', student)
      .expect(400);
  });
  it('documents protected routes and the enrollment payload', async () => {
    const {
      body: { paths },
    } = await client().get('/api/docs-json').expect(200);
    const create = paths[url].post;
    expect(
      create.requestBody.content['application/json'].schema.required,
    ).toEqual(['courseId']);
    for (const op of [
      create,
      paths[url].get,
      paths[url + '/{courseId}'].delete,
      paths[url + '/{courseId}/access'].get,
    ]) {
      expect(op.security).toEqual([{ bearer: [] }]);
      expect(Object.keys(op.responses)).toEqual(
        expect.arrayContaining(['400', '401', '403']),
      );
    }
  });
});

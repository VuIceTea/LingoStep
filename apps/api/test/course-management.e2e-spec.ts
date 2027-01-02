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
import { PrismaService } from '../src/prisma/prisma.service.js';

import { Prisma } from '../src/generated/prisma/client.js';
import { setupSwagger } from '../src/config/swagger.config.js';

describe('Course management (e2e)', () => {
  let app: INestApplication<App>;
  let adminToken: string;
  let studentToken: string;
  let teacherToken: string;
  const publicUrl = '/api/v1/courses';
  const adminUrl = '/api/v1/admin/courses';
  const examTypeId = randomUUID();
  const id = randomUUID();

  const accounts = [Role.ADMIN, Role.STUDENT, Role.TEACHER].map((role) => ({
    id: randomUUID(),
    email: role + '@example.com',
    display_name: role,
    email_verified_at: null,
    status: 'active',
    roles: [{ role }],
  }));

  const course = { findUnique: vi.fn(), update: vi.fn(), create: vi.fn() };
  const prisma = {
    courseAssignment:{findUnique:async()=>null,findFirst:async()=>null},
    course,
    examType: { findUnique: vi.fn() },
    user: {
      findFirst: async ({ where }: { where: { id: string; status: string } }) =>
        accounts.find(
          (user) => user.id === where.id && user.status === where.status,
        ) ?? null,
    },
    $transaction: vi.fn(async (operations) => {
      return operations({
        session: { upsert: async () => ({ id: randomUUID() }) },
        refreshToken: { create: async () => ({}) },
      });
    }),
  };

  beforeAll(async () => {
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
    adminToken = (await tokens.issue(accounts[0].id, { method: 'password', claims: { sessionKey: randomUUID() } }))
      .accessToken;
    teacherToken = (await tokens.issue(accounts[2].id, { method: 'password', claims: { sessionKey: randomUUID() } }))
      .accessToken;
    studentToken = (await tokens.issue(accounts[1].id, { method: 'password', claims: { sessionKey: randomUUID() } }))
      .accessToken;
  });

  beforeEach(() => {
    course.findUnique.mockReset();
    course.create.mockReset();
    course.update.mockReset();
    prisma.examType.findUnique.mockReset();
  });
  afterAll(async () => {
    await app?.close();
  });

  const input = {
    examTypeId,
    title: 'TOEIC 650',
    slug: 'toeic-650',
    description: 'Listening and reading',
  };
  const detailUrl = adminUrl + '/' + id;
  const statusUrl = detailUrl + '/status';
  const draft = { id, title: input.title, slug: input.slug, status: 'draft' };
  function client() {
    return request(app.getHttpServer());
  }
  function adminWrite(url: string, body: object) {
    const req = url === adminUrl ? client().post(url) : client().patch(url);
    return req.set('Authorization', 'Bearer ' + adminToken).send(body);
  }
  function dbError(code: string) {
    return new Prisma.PrismaClientKnownRequestError('Mock database error', {
      code,
      clientVersion: Prisma.prismaVersion.client,
    });
  }
  function mockState(status: string, lessons = 1, examStatus = 'active') {
    course.findUnique.mockResolvedValue({
      id,
      status,
      exam_type: { status: examStatus },
      _count: { lessions: lessons },
    });
  }
  describe.each([
    { method: 'post', url: adminUrl, body: input },
    { method: 'patch', url: detailUrl, body: { title: input.title } },
    { method: 'patch', url: statusUrl, body: { status: 'published' } },
    { method: 'get', url: detailUrl, body: undefined },
  ] as const)('$method $url access', ({ method, url, body }) => {
    it.each(['guest', 'student', 'teacher'])(
      'blocks %s before querying courses',
      async (role) => {
        const req = client()[method](url);
        if (role !== 'guest')
          req.set(
            'Authorization',
            'Bearer ' + (role === 'teacher' ? teacherToken : studentToken),
          );
        if (body) req.send(body);
        await req.expect(role === 'guest' ? 401 : 403);
        expect(prisma.examType.findUnique).not.toHaveBeenCalled();
        expect(course.findUnique).not.toHaveBeenCalled();
        expect(course.create).not.toHaveBeenCalled();
        expect(course.update).not.toHaveBeenCalled();
      },
    );
  });

  describe('POST /admin/courses', () => {
    it('creates a draft using the signed-in admin and normalized input', async () => {
      prisma.examType.findUnique.mockResolvedValue({ id: examTypeId });
      const created = {
        ...draft,
        owner_id: accounts[0].id,
        exam_type_id: examTypeId,
        description: input.description,
      };
      course.create.mockResolvedValue(created);
      await adminWrite(adminUrl, {
        ...input,
        title: ' TOEIC 650 ',
        slug: ' TOEIC-650 ',
      }).expect(201, created);
      expect(course.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            title: input.title,
            slug: input.slug,
            description: input.description,
            owner_id: accounts[0].id,
            exam_type_id: examTypeId,
            status: 'draft',
          },
        }),
      );
    });
    it.each([
      { examTypeId: 'invalid' },
      { ownerId: id },
      { status: 'published' },
      { slug: 'bad slug' },
    ])('rejects %j before accessing Prisma', async (fields) => {
      await adminWrite(adminUrl, { ...input, ...fields }).expect(400);
      expect(prisma.examType.findUnique).not.toHaveBeenCalled();
      expect(course.create).not.toHaveBeenCalled();
    });
    it('returns 404 when no active exam type matches', async () => {
      prisma.examType.findUnique.mockResolvedValue(null);
      await adminWrite(adminUrl, input).expect(404);
      expect(course.create).not.toHaveBeenCalled();
    });
    it('returns 409 for a duplicate slug', async () => {
      prisma.examType.findUnique.mockResolvedValue({ id: examTypeId });
      course.create.mockRejectedValue(dbError('P2002'));
      const { body } = await adminWrite(adminUrl, input).expect(409);
      expect(body.message).toBe('Slug khóa học đã tồn tại.');
    });
  });

  describe('PATCH /admin/courses/:id', () => {
    it('edits a title without overwriting the slug or status', async () => {
      const updated = { ...draft, title: 'TOEIC 750' };
      course.update.mockResolvedValue(updated);
      await adminWrite(detailUrl, { title: ' TOEIC 750 ' }).expect(
        200,
        updated,
      );
      const args = course.update.mock.calls[0][0];
      expect(args.where).toEqual({ id });
      expect(args.data).toEqual({
        title: updated.title,
        updated_at: expect.any(Date),
      });
    });
    it.each([
      {},
      { status: 'archived' },
      { ownerId: id },
      { examTypeId },
      { slug: 'bad--slug' },
    ])('rejects %j', async (fields) => {
      await adminWrite(detailUrl, fields).expect(400);
      expect(course.update).not.toHaveBeenCalled();
    });
    it.each([
      ['P2002', 409],
      ['P2025', 404],
    ] as const)('maps %s to %i', async (code, status) => {
      course.update.mockRejectedValue(dbError(code));
      await adminWrite(detailUrl, { slug: 'new-slug' }).expect(status);
    });
    it('rejects an invalid ID before editing', async () => {
      await adminWrite(adminUrl + '/bad', { title: input.title }).expect(400);
      expect(course.update).not.toHaveBeenCalled();
    });
  });

  describe('PATCH /admin/courses/:id/status', () => {
    it.each([
      ['draft', 'published'],
      ['published', 'draft'],
      ['published', 'archived'],
      ['archived', 'draft'],
    ])('changes %s to %s', async (from, status) => {
      mockState(from);
      const updated = { ...draft, status };
      course.update.mockResolvedValue(updated);
      await adminWrite(statusUrl, { status }).expect(200, updated);
      expect(course.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id, status: from }),
          data: { status, updated_at: expect.any(Date) },
        }),
      );
    });
    it.each([
      {
        from: 'draft',
        to: 'archived',
        count: 1,
        exam: 'active',
        message: 'Không thể chuyển sang trạng thái này.',
      },
      {
        from: 'archived',
        to: 'published',
        count: 1,
        exam: 'active',
        message: 'Không thể chuyển sang trạng thái này.',
      },
      {
        from: 'draft',
        to: 'published',
        count: 0,
        exam: 'active',
        message: 'Khóa học phải có ít nhất một bài học.',
      },
      {
        from: 'draft',
        to: 'published',
        count: 2,
        exam: 'inactive',
        message: 'Loại kỳ thi đã ngừng hoạt động.',
      },
    ])(
      'returns 409 for $from -> $to ($message)',
      async ({ from, to, count, exam, message }) => {
        mockState(from, count, exam);
        const { body } = await adminWrite(statusUrl, { status: to }).expect(
          409,
        );
        expect(body.message).toBe(message);
        expect(course.update).not.toHaveBeenCalled();
      },
    );
    it('rejects invalid status after only the audit snapshot', async () => {
      await adminWrite(statusUrl, { status: 'active' }).expect(400);
      expect(course.findUnique).toHaveBeenCalledTimes(1);
      expect(course.findUnique).toHaveBeenCalledWith({ where: { id } });
      expect(course.update).not.toHaveBeenCalled();
    });
    it('returns 404 when the course does not exist', async () => {
      course.findUnique.mockResolvedValue(null);
      await adminWrite(statusUrl, { status: 'published' }).expect(404);
      expect(course.update).not.toHaveBeenCalled();
    });
    it('returns 409 if publication conditions change before the write', async () => {
      mockState('draft');
      course.update.mockRejectedValue(dbError('P2025'));
      await adminWrite(statusUrl, { status: 'published' }).expect(409);
    });
  });
  describe('Course details', () => {
    const url = publicUrl + '/' + input.slug;
    it('allows guests to view a published course by slug', async () => {
      const result = {
        id,
        title: input.title,
        slug: input.slug,
        description: input.description,
        exam_type: { id: examTypeId, code: 'TOEIC', name: 'TOEIC' },
      };
      course.findUnique.mockResolvedValue(result);
      await client().get(url).expect(200, result);
      expect(course.findUnique.mock.calls[0][0].select.lessions).toEqual({
        orderBy: { position: 'asc' },
        select: { id: true, title: true, position: true },
      });
      expect(course.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            slug: input.slug,
            status: 'published',
            exam_type: { status: 'active' },
          },
        }),
      );
    });
    it('returns 404 when no public course matches', async () => {
      course.findUnique.mockResolvedValue(null);
      await client().get(url).expect(404);
    });
    it('allows admins to retrieve a draft by UUID', async () => {
      course.findUnique.mockResolvedValue(draft);
      await client()
        .get(detailUrl)
        .set('Authorization', 'Bearer ' + adminToken)
        .expect(200, draft);
      expect(course.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id } }),
      );
    });
    it('rejects invalid UUIDs before looking up the record', async () => {
      await client()
        .get(adminUrl + '/bad')
        .set('Authorization', 'Bearer ' + adminToken)
        .expect(400);
      expect(course.findUnique).not.toHaveBeenCalled();
    });
    it('returns 404 for an unknown UUID', async () => {
      course.findUnique.mockResolvedValue(null);
      await client()
        .get(detailUrl)
        .set('Authorization', 'Bearer ' + adminToken)
        .expect(404);
    });
  });

  describe('Course OpenAPI documentation', () => {
    async function paths() {
      const { body } = await client().get('/api/docs-json').expect(200);
      return body.paths;
    }
    it.each([publicUrl, adminUrl])(
      'documents the correct filters and paginated response for %s',
      async (url) => {
        const op = (await paths())[url].get;
        const admin = url === adminUrl;
        const expected = ['search', 'examTypeId', 'page', 'limit'];
        if (admin) expected.push('status', 'ownerId');
        expect(
          op.parameters.map((p: { name: string }) => p.name).sort(),
        ).toEqual(expected.sort());
        const page =
          op.responses[200].content['application/json'].schema.properties;
        expect(page.meta.required).toEqual(
          expect.arrayContaining([
            'page',
            'limit',
            'total',
            'totalPages',
            'hasNextPage',
            'hasPreviousPage',
          ]),
        );
        const item = page.data.items.properties;
        expect(item.exam_type.properties).toHaveProperty('code');
        if (admin) {
          expect(item.owner.properties).toHaveProperty('display_name');
          expect(item.status.enum).toContain('draft');
        } else {
          expect(item).not.toHaveProperty('owner');
          expect(item).not.toHaveProperty('status');
        }
        const req = client().get(url).query({ page: 0 });
        if (admin) req.set('Authorization', 'Bearer ' + adminToken);
        const bad = await req.expect(400);
        expect(
          op.responses[400].content['application/json'].schema.example,
        ).toEqual(bad.body);
      },
    );
    it('documents slug and UUID path parameters on the correct routes', async () => {
      const routes = await paths();
      const pub = routes[publicUrl + '/{slug}'].get;
      expect(pub.parameters).toContainEqual(
        expect.objectContaining({ name: 'slug', in: 'path', required: true }),
      );
      expect(pub.security ?? []).toEqual([]);
      const detail = routes[adminUrl + '/{id}'];
      const status = routes[adminUrl + '/{id}/status'].patch;
      for (const op of [detail.get, detail.patch, status]) {
        expect(op.parameters).toContainEqual(
          expect.objectContaining({
            name: 'id',
            in: 'path',
            required: true,
            schema: expect.objectContaining({ format: 'uuid' }),
          }),
        );
      }
    });
    it('documents bearer authentication and errors on all admin operations', async () => {
      const routes = await paths();
      const detail = routes[adminUrl + '/{id}'];
      for (const op of [
        routes[adminUrl].get,
        routes[adminUrl].post,
        detail.get,
        detail.patch,
        routes[adminUrl + '/{id}/status'].patch,
      ]) {
        expect(op.security).toEqual([{ bearer: [] }]);
        expect(Object.keys(op.responses)).toEqual(
          expect.arrayContaining(['400', '401', '403']),
        );
      }
    });
    it('distinguishes creation, partial editing and publication bodies', async () => {
      const routes = await paths();
      const create = routes[adminUrl].post;
      const edit = routes[adminUrl + '/{id}'].patch;
      const status = routes[adminUrl + '/{id}/status'].patch;
      const content = 'application/json';
      expect(
        create.requestBody.content[content].schema.required.sort(),
      ).toEqual(['description', 'examTypeId', 'slug', 'title']);
      expect(
        Object.keys(edit.requestBody.content[content].schema.properties).sort(),
      ).toEqual(['cover', 'description', 'level', 'overview', 'price', 'skills', 'slug', 'title']);
      expect(
        status.requestBody.content[content].schema.properties.status.enum,
      ).toEqual(expect.arrayContaining(['draft', 'published', 'archived']));
      for (const op of [create, edit, status])
        expect(Object.keys(op.responses)).toEqual(
          expect.arrayContaining(['404', '409']),
        );
    });
  });
});

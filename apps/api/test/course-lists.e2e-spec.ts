import { httpFixture, securityFixture } from './fixtures.js';
﻿import { randomUUID } from 'node:crypto';
import { TokenService } from '@nestjs/authentication';
import { type INestApplication, StandardSchemaValidationPipe, } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { Role } from '../src/common/enums/role.enum.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Course lists (e2e)', () => {
  let app: INestApplication<App>;
  let adminToken: string;
  let studentToken: string;
  const publicUrl = '/api/v1/courses';
  const adminUrl = '/api/v1/admin/courses';
  const examTypeId = randomUUID();
  const ownerId = randomUUID();
  const visible = { status: 'published', exam_type: { status: 'active' } };
  const accounts = [Role.ADMIN, Role.STUDENT].map((role) => ({
    id: randomUUID(),
    email: role + '@example.com',
    display_name: role,
    email_verified_at: null,
    status: 'active',
    roles: [{ role }],
  }));

  const course = { findMany: vi.fn(), count: vi.fn() };
  const prisma = {
    course,
    user: {
      findFirst: async ({ where }: { where: { id: string; status: string } }) =>
        accounts.find(
          (user) => user.id === where.id && user.status === where.status,
        ) ?? null,
    },
    // TokenService uses a callback transaction, course lists use a query array.
    $transaction: vi.fn(async (operations) => {
      if (Array.isArray(operations)) return Promise.all(operations);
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
    await app.init();

    const tokens = app.get(TokenService);
    adminToken = (await tokens.issue(accounts[0].id, { method: 'password', claims: { sessionKey: randomUUID() } }))
      .accessToken;
    studentToken = (await tokens.issue(accounts[1].id, { method: 'password', claims: { sessionKey: randomUUID() } }))
      .accessToken;
  });

  beforeEach(() => {
    vi.clearAllMocks();
    course.findMany.mockResolvedValue([]);
    course.count.mockResolvedValue(0);
  });

  afterAll(async () => {
    await app?.close();
  });

  function list(url: string, token?: string) {
    const req = request(app.getHttpServer()).get(url);
    if (token) req.set('Authorization', 'Bearer ' + token);
    return req;
  }

  function expectQuery(where: object, skip: number, take: number) {
    expect(course.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where,
        skip,
        take,
        orderBy: [{ created_at: 'desc' }, { id: 'asc' }],
      }),
    );
    expect(course.count).toHaveBeenCalledWith({ where });
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Array), {
      isolationLevel: 'RepeatableRead',
    });
  }

  it('selects catalog fields only for visible courses', async () => {
    await list(publicUrl + '/catalog/cards?limit=100').expect(200);
    expectQuery(visible, 0, 100);
    expect(course.findMany.mock.calls[0][0].select).toMatchObject({
      price: true, level: true, skills: true, cover: true,
      _count: { select: { lessions: true } },
    });
  });

  function expectNoQuery() {
    expect(course.findMany).not.toHaveBeenCalled();
    expect(course.count).not.toHaveBeenCalled();
  }

  describe.each([publicUrl, adminUrl])('GET %s', (url) => {
    const admin = url === adminUrl;
    const getPage = () => list(url, admin ? adminToken : undefined);
    const baseWhere = admin ? {} : visible;

    it('uses default pagination and ignores blank search', async () => {
      const { body } = await getPage().query({ search: '   ' }).expect(200);
      expectQuery(baseWhere, 0, 20);
      expect(body).toEqual({
        data: [],
        meta: {
          page: 1,
          limit: 20,
          total: 0,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: false,
        },
      });
    });

    it('combines title or slug search with filters and counts all matches', async () => {
      const filters = admin ? { status: 'draft', ownerId } : {};
      const rows = [
        { id: randomUUID(), title: 'TOEIC 650' },
        { id: randomUUID(), title: 'TOEIC 750' },
      ];
      course.findMany.mockResolvedValue(rows);
      course.count.mockResolvedValue(7);
      const { body } = await getPage()
        .query({
          search: ' TOEIC ',
          examTypeId,
          ...filters,
          page: '3',
          limit: '2',
        })
        .expect(200);
      const match = { contains: 'TOEIC', mode: 'insensitive' };
      expectQuery(
        {
          ...(admin ? { status: 'draft', owner_id: ownerId } : visible),
          exam_type_id: examTypeId,
          OR: [{ title: match }, { slug: match }],
        },
        4,
        2,
      );
      expect(body).toEqual({
        data: rows,
        meta: {
          page: 3,
          limit: 2,
          total: 7,
          totalPages: 4,
          hasNextPage: true,
          hasPreviousPage: true,
        },
      });
    });

    it('returns the last partial page without a next page', async () => {
      const rows = [{ id: randomUUID(), title: 'IELTS' }];
      course.findMany.mockResolvedValue(rows);
      course.count.mockResolvedValue(5);
      const { body } = await getPage().query({ page: 3, limit: 2 }).expect(200);
      expectQuery(baseWhere, 4, 2);
      expect(body).toEqual({
        data: rows,
        meta: {
          page: 3,
          limit: 2,
          total: 5,
          totalPages: 3,
          hasNextPage: false,
          hasPreviousPage: true,
        },
      });
    });

    it.each([
      { page: 0 },
      { page: 1.5 },
      { limit: 0 },
      { limit: 101 },
      { examTypeId: 'bad' },
    ])('rejects invalid query %j', async (query) => {
      await getPage().query(query).expect(400);
      expectNoQuery();
    });
  });

  it('escapes percent, underscore and backslash in search', async () => {
    await list(publicUrl).query({ search: '50%_A\\B' }).expect(200);
    const match = { contains: '50\\%\\_A\\\\B', mode: 'insensitive' };
    expectQuery({ ...visible, OR: [{ title: match }, { slug: match }] }, 0, 20);
  });

  it.each([{ status: 'draft' }, { ownerId }])(
    'rejects admin-only public filter %j',
    async (query) => {
      await list(publicUrl).query(query).expect(400);
      expectNoQuery();
    },
  );

  it.each([{ status: 'invalid' }, { ownerId: 'bad' }])(
    'rejects invalid admin filter %j',
    async (query) => {
      await list(adminUrl, adminToken).query(query).expect(400);
      expectNoQuery();
    },
  );

  it('requires authentication for the admin list', async () => {
    await list(adminUrl).expect(401);
    expectNoQuery();
  });

  it('forbids students from listing admin courses', async () => {
    await list(adminUrl, studentToken).expect(403);
    expectNoQuery();
  });
});

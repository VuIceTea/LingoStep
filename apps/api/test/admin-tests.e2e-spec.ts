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
import { Prisma } from '../src/generated/prisma/client.js';
import { adminTest } from '../src/tests/dto/test.responses.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('POST /api/v1/admin/tests', () => {
  let app: INestApplication<App>;
  const url = '/api/v1/admin/tests';
  const input = {
    examTypeId: randomUUID(),
    title: ' TOEIC Test 01 ',
    slug: ' TOEIC-01 ',
  };
  const accounts = [Role.ADMIN, Role.STUDENT, Role.TEACHER].map((role) => ({
    id: randomUUID(),
    email: role + '@example.com',
    display_name: role,
    status: 'active',
    email_verified_at: null,
    roles: [{ role }],
  }));
  const tokens = new Map<Role, string>();

  const tx = { examType: { findUnique: vi.fn() }, test: { create: vi.fn() } };
  const prisma = {
    user: {
      findFirst: async ({ where }: { where: { id: string; status: string } }) =>
        accounts.find((a) => a.id === where.id && a.status === where.status) ??
        null,
    },
    $transaction: vi.fn(),
  };
  beforeAll(async () => {
    prisma.$transaction.mockImplementation(async (work) =>
      work({
        session: { upsert: async () => ({ id: randomUUID() }) },
        refreshToken: { create: async () => ({}) },
      }),
    );
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    setupSwagger(app);
    await app.init();
    for (const account of accounts) {
      const { accessToken } = await app
        .get(TokenService)
        .issue(account.id, { method: 'password' });
      tokens.set(account.roles[0].role, accessToken);
    }
  });
  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (work) => work(tx));
    tx.examType.findUnique.mockImplementation(async ({ where }) => ({
      id: where.id,
    }));
    tx.test.create.mockImplementation(async ({ data }) => ({
      ...data,
      id: randomUUID(),
      archived_at: null,
      created_at: new Date(),
      updated_at: new Date(),
    }));
  });
  function post(body: object, role: Role | null = Role.ADMIN) {
    const req = request(app.getHttpServer()).post(url);
    if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
    return req.send(body);
  }
  it('uses the authenticated owner and normalizes test metadata', async () => {
    const { body } = await post(input).expect(201);
    expect(adminTest.parse(body)).toEqual(body);
    expect(body).toMatchObject({
      owner_id: accounts[0].id,
      title: 'TOEIC Test 01',
      slug: 'toeic-01',
      exam_type_id: input.examTypeId,
      archived_at: null,
    });
    expect(tx.examType.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: input.examTypeId, status: 'active' },
      }),
    );
    expect(tx.test.create.mock.calls[0][0].data).toEqual({
      owner_id: accounts[0].id,
      exam_type_id: input.examTypeId,
      title: 'TOEIC Test 01',
      slug: 'toeic-01',
    });
  });
  it.each([
    [null, 401],
    [Role.STUDENT, 403],
    [Role.TEACHER, 403],
  ] as const)('rejects %s', async (role, status) => {
    await post(input, role).expect(status);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it.each([
    { title: ' ' },
    { slug: 'test--01' },
    { examTypeId: 'bad' },
    { ownerId: randomUUID() },
    { owner_id: randomUUID() },
    { status: 'published' },
  ])('rejects invalid fields %j', async (changes) => {
    await post({ ...input, ...changes }).expect(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it('rejects missing or inactive exam types', async () => {
    tx.examType.findUnique.mockResolvedValue(null);
    await post(input).expect(404);
    expect(tx.test.create).not.toHaveBeenCalled();
  });
  it.each(['P2002', 'P2003', 'P2034'])('returns 409 on %s', async (code) => {
    tx.test.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('mock', {
        code,
        clientVersion: Prisma.prismaVersion.client,
      }),
    );
    await post(input).expect(409);
  });
  it('documents the admin endpoint and input fields', async () => {
    const { body } = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);
    const op = body.paths[url].post;
    expect(op.security).toEqual([{ bearer: [] }]);
    expect(
      op.requestBody.content['application/json'].schema.required.sort(),
    ).toEqual(['examTypeId', 'slug', 'title']);
    expect(Object.keys(op.responses)).toEqual([
      '201',
      '400',
      '401',
      '403',
      '404',
      '409',
    ]);
  });
});

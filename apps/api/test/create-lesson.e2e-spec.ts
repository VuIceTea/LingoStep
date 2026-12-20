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
import { createdLesson } from '../src/lessons/dto/lesson.responses.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('POST /api/v1/admin/courses/:courseId/lessons', () => {
  let app: INestApplication<App>;
  const courseId = randomUUID(),
    examTypeId = randomUUID(),
    mediaId = randomUUID(),
    practiceTestId = randomUUID();
  const url = (id: string) => '/api/v1/admin/courses/' + id + '/lessons';
  const input = {
    position: 1,
    title: ' Part 1 ',
    contentMd: '    Example  \n',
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
  const tx = {
    course: { findUnique: vi.fn() },
    mediaAsset: { findUnique: vi.fn() },
    test: { findUnique: vi.fn() },
    lesson: { create: vi.fn() },
  };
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
    tx.course.findUnique.mockResolvedValue({ exam_type_id: examTypeId });
    tx.mediaAsset.findUnique.mockResolvedValue({ id: mediaId });
    tx.test.findUnique.mockResolvedValue({ exam_type_id: examTypeId });
    tx.lesson.create.mockImplementation(async ({ data }) => ({
      ...data,
      id: randomUUID(),
      created_at: new Date(),
      updated_at: new Date(),
      media_id: data.media_id ?? null,
      practice_test_id: data.practice_test_id ?? null,
      is_required: data.is_required ?? false,
    }));
  });

  function post(
    body: object,
    role: Role | null = Role.ADMIN,
    id: string = courseId,
  ) {
    const req = request(app.getHttpServer()).post(url(id));
    if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
    return req.send(body);
  }

  it('uses the course from the URL, trims the title and preserves Markdown', async () => {
    const { body } = await post(input).expect(201);
    expect(createdLesson.parse(body)).toEqual(body);
    expect(body).toMatchObject({
      course_id: courseId,
      position: 1,
      title: 'Part 1',
      content_md: input.contentMd,
      media_id: null,
      practice_test_id: null,
      is_required: false,
    });
    expect(tx.course.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: courseId } }),
    );
    expect(tx.mediaAsset.findUnique).not.toHaveBeenCalled();
    expect(tx.test.findUnique).not.toHaveBeenCalled();
  });
  it('links media and an unarchived practice test of the same exam type', async () => {
    const { body } = await post({
      ...input,
      mediaId,
      practiceTestId,
      isRequired: true,
    }).expect(201);
    expect(tx.mediaAsset.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: mediaId } }),
    );
    expect(tx.test.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: practiceTestId, archived_at: null },
      }),
    );
    expect(body).toMatchObject({
      media_id: mediaId,
      practice_test_id: practiceTestId,
      is_required: true,
    });
  });
  it.each([
    [null, 401],
    [Role.STUDENT, 403],
    [Role.TEACHER, 403],
  ] as const)('blocks role %s with %i', async (role, status) => {
    await post(input, role).expect(status);
    expect(tx.lesson.create).not.toHaveBeenCalled();
  });
  it('rejects an invalid course UUID', async () => {
    await post(input, Role.ADMIN, 'bad').expect(400);
    expect(tx.course.findUnique).not.toHaveBeenCalled();
  });
  it.each([
    { position: 0 },
    { courseId },
    { contentMd: '   ' },
    { mediaId: 'bad' },
  ])('rejects invalid body %j', async (fields) => {
    await post({ ...input, ...fields }).expect(400);
    expect(tx.course.findUnique).not.toHaveBeenCalled();
  });
  it.each(['course', 'mediaAsset', 'test'] as const)(
    'rejects a missing %s before insertion',
    async (model) => {
      tx[model].findUnique.mockResolvedValue(null);
      await post({ ...input, mediaId, practiceTestId }).expect(404);
      expect(tx.lesson.create).not.toHaveBeenCalled();
    },
  );
  it('rejects practice tests from another exam type', async () => {
    tx.test.findUnique.mockResolvedValue({ exam_type_id: randomUUID() });
    await post({ ...input, practiceTestId }).expect(409);
    expect(tx.lesson.create).not.toHaveBeenCalled();
  });
  it.each(['P2002', 'P2003', 'P2034'])(
    'maps database conflict %s to HTTP 409',
    async (code) => {
      tx.lesson.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('mock', {
          code,
          clientVersion: Prisma.prismaVersion.client,
        }),
      );
      const { body } = await post(input).expect(409);
      if (code === 'P2002')
        expect(body.message).toBe(
          'Vị trí bài học đã tồn tại trong khóa học này.',
        );
    },
  );
  it('documents the route, authorization, body and status codes', async () => {
    const { body } = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);
    const op = body.paths[url('{courseId}')].post;
    expect(op.security).toEqual([{ bearer: [] }]);
    expect(
      op.requestBody.content['application/json'].schema.required.sort(),
    ).toEqual(['contentMd', 'position', 'title']);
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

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
import { Prisma } from '../src/generated/prisma/client.js';
import { createdLesson } from '../src/lessons/dto/lesson.responses.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Admin lesson writes', () => {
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
    lesson: {
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      findMany: vi.fn(),
    },
  };
  const prisma = {
    courseAssignment:{findUnique:async()=>null,findFirst:async()=>null},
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
    const mod = await httpFixture(Test.createTestingModule({ imports: [AppModule] }))
      .overrideProvider(PrismaService)
      .useValue(Object.assign(prisma, securityFixture(), { permissionRevision: { findFirst: async () => null } }))
      .compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    setupSwagger(app);
    await app.init();
    for (const account of accounts) {
      const { accessToken } = await app
        .get(TokenService)
        .issue(account.id, { method: 'password', claims: { sessionKey: randomUUID() } });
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
    tx.mediaAsset.findUnique.mockResolvedValue({
      kind: 'video', status: 'ready', mime_type: 'video/mp4',
    });
    tx.test.findUnique.mockResolvedValue({ exam_type_id: examTypeId });
    tx.lesson.create.mockImplementation(async ({ data }) => ({
      ...data,
      id: randomUUID(),
      created_at: new Date(),
      updated_at: new Date(),
      media_id: data.media_id ?? null,
      media: data.media_id
        ? { kind: 'video', status: 'ready', mime_type: 'video/mp4', duration_ms: 5000 }
        : null,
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
  it.each([
    { status: 'pending' },
    { mime_type: 'image/png' },
    { mime_type: 'video/unknown' },
  ])('rejects unsuitable lesson media %j', async (fields) => {
    tx.mediaAsset.findUnique.mockResolvedValue({
      kind: 'video', status: 'ready', mime_type: 'video/mp4', ...fields,
    });
    await post({ ...input, mediaId }).expect(409);
    expect(tx.lesson.create).not.toHaveBeenCalled();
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

  describe('PATCH lesson and reorder', () => {
    const first = randomUUID(),
      second = randomUUID();
    function patch(path: string, body: object, role: Role | null = Role.ADMIN) {
      const req = request(app.getHttpServer()).patch(
        url(courseId) + '/' + path,
      );
      if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
      return req.send(body);
    }
    it.each([
      [null, 401],
      [Role.STUDENT, 403],
      [Role.TEACHER, 403],
    ] as const)('blocks %s on both routes', async (role, status) => {
      await patch(first, { title: 'test' }, role).expect(status);
      await patch('reorder', { lessonIds: [first] }, role).expect(status);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it('scopes edits to the course, clears links and preserves omitted fields', async () => {
      tx.lesson.update.mockResolvedValue({ id: first });
      await patch(first, {
        title: ' New ',
        mediaId: null,
        practiceTestId: null,
        isRequired: false,
      }).expect(200);
      const { where, data } = tx.lesson.update.mock.calls[0][0];
      expect(where).toEqual({
        id_course_id: { id: first, course_id: courseId },
      });
      expect(data).toMatchObject({
        title: 'New',
        media_id: null,
        practice_test_id: null,
        is_required: false,
        updated_at: expect.any(Date),
      });
      expect(data.content_md).toBeUndefined();
      expect(data.position).toBeUndefined();
      expect(tx.mediaAsset.findUnique).not.toHaveBeenCalled();
      expect(tx.test.findUnique).not.toHaveBeenCalled();
    });
    it('returns 404 for a lesson outside this course', async () => {
      tx.lesson.update.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('mock', {
          code: 'P2025',
          clientVersion: Prisma.prismaVersion.client,
        }),
      );
      await patch(first, { title: 'New' }).expect(404);
    });
    it('validates new links before updating', async () => {
      tx.mediaAsset.findUnique.mockResolvedValue({
        kind: 'audio', status: 'pending', mime_type: 'audio/mpeg',
      });
      await patch(first, { mediaId }).expect(409);
      expect(tx.lesson.update).not.toHaveBeenCalled();
      tx.mediaAsset.findUnique.mockResolvedValue(null);
      await patch(first, { mediaId }).expect(404);
      tx.test.findUnique.mockResolvedValue({ exam_type_id: randomUUID() });
      await patch(first, { practiceTestId }).expect(409);
      expect(tx.lesson.update).not.toHaveBeenCalled();
    });
    it.each([{}, { position: 2 }, { contentMd: ' ' }])(
      'rejects invalid edits %j',
      async (body) => {
        await patch(first, body).expect(400);
        expect(tx.lesson.update).not.toHaveBeenCalled();
      },
    );
    it.each(
      [[], [first, first.toUpperCase()], ['bad']].map((lessonIds) => ({
        lessonIds,
      })),
    )('rejects malformed orders %j', async (body) => {
      await patch('reorder', body).expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    const rows = [
      { id: first, position: 1 },
      { id: second, position: 2 },
    ];
    it.each([{ lessonIds: [first] }, { lessonIds: [first, randomUUID()] }])(
      'rejects missing or foreign lessons %j',
      async (body) => {
        tx.lesson.findMany.mockResolvedValue(rows);
        await patch('reorder', body).expect(400);
        expect(tx.lesson.updateMany).not.toHaveBeenCalled();
        expect(tx.lesson.update).not.toHaveBeenCalled();
      },
    );
    it('swaps occupied positions in one transaction', async () => {
      const swapped = [
        { id: second, position: 1 },
        { id: first, position: 2 },
      ];
      tx.lesson.findMany
        .mockResolvedValueOnce(rows)
        .mockResolvedValueOnce(swapped);
      await patch('reorder', { lessonIds: [second, first] }).expect(
        200,
        swapped,
      );
      expect(prisma.$transaction).toHaveBeenCalledExactlyOnceWith(
        expect.any(Function),
        { isolationLevel: 'Serializable' },
      );
      expect(tx.lesson.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { course_id: courseId },
          orderBy: { position: 'asc' },
        }),
      );
      expect(tx.lesson.updateMany).toHaveBeenCalledWith({
        where: { course_id: courseId, id: { in: [second, first] } },
        data: { position: { multiply: -1 } },
      });
      expect(tx.lesson.updateMany).toHaveBeenCalledBefore(tx.lesson.update);
      for (const { id, position } of swapped) {
        expect(tx.lesson.update).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id_course_id: { id, course_id: courseId } },
            data: { position, updated_at: expect.any(Date) },
          }),
        );
      }
    });
    it('skips unchanged positions', async () => {
      tx.lesson.findMany.mockResolvedValue(rows);
      await patch('reorder', { lessonIds: [first, second] }).expect(200, rows);
      expect(tx.lesson.updateMany).not.toHaveBeenCalled();
      expect(tx.lesson.update).not.toHaveBeenCalled();
    });
    it('returns 404 for a missing course', async () => {
      tx.course.findUnique.mockResolvedValue(null);
      await patch('reorder', { lessonIds: [first] }).expect(404);
    });
    it('documents both PATCH operations', async () => {
      const { body } = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      for (const suffix of ['reorder', '{lessonId}']) {
        const op = body.paths[url('{courseId}') + '/' + suffix].patch;
        expect(op.security).toEqual([{ bearer: [] }]);
        expect(
          op.requestBody.content['application/json'].schema.properties,
        ).toHaveProperty(suffix === 'reorder' ? 'lessonIds' : 'title');
      }
    });
  });
});

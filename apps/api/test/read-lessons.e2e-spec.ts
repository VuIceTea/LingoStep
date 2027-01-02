import { httpFixture, securityFixture } from './fixtures.js';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import { MediaStorageService } from '../src/media/media-storage.service.js';
import { randomUUID } from 'node:crypto';
import { TokenService } from '@nestjs/authentication';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { Role } from '../src/common/enums/role.enum.js';
import { setupSwagger } from '../src/config/swagger.config.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Lesson reads (e2e)', () => {
  let app: INestApplication<App>;
  const courseId = randomUUID(),
    lessonId = randomUUID();
  const student = '/api/v1/courses/' + courseId + '/lessons';
  const admin = '/api/v1/admin/courses/' + courseId + '/lessons';
  const summary = {
    id: lessonId,
    course_id: courseId,
    title: 'Part 1',
    position: 1,
    is_required: true,
  };
  const detail = {
    ...summary,
    content_md: '## Listening',
    media_id: null,
    media: null,
    practice_test_id: null,
  };
  const dates = {
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-02T00:00:00.000Z',
  };
  const accounts = [Role.ADMIN, Role.STUDENT, Role.TEACHER].map((role) => ({
    id: randomUUID(),
    email: role + '@example.com',
    display_name: role,
    roles: [{ role }],
    status: 'active',
    email_verified_at: null,
  }));
  const tokens = new Map<Role, string>();
  const signReadUrl = vi.fn(),putObject=vi.fn(),deleteObject=vi.fn();
  const lesson = { findMany: vi.fn(), findUnique: vi.fn() };
  const enrollment = { findFirst: vi.fn(), updateMany: vi.fn() };
  const course = { findUnique: vi.fn() };
  const prisma = {
    course,
    lesson,
    enrollment,
    user: {
      findFirst: async ({ where }: { where: { id: string; status: string } }) =>
        accounts.find((a) => a.id === where.id && a.status === where.status) ??
        null,
    },
    $transaction: vi.fn(async (work: (tx: object) => Promise<unknown>) =>
      work({
        enrollment,
        lesson,
        session: { upsert: async () => ({ id: randomUUID() }) },
        refreshToken: { create: async () => ({}) },
      }),
    ),
  };
  beforeAll(async () => {
    const mod = await httpFixture(Test.createTestingModule({ imports: [AppModule] }))
      .overrideProvider(PrismaService)
      .useValue(Object.assign(prisma, securityFixture(), { permissionRevision: { findFirst: async () => null } }))
      .overrideProvider(MediaStorageService)
      .useValue({ signReadUrl,putObject,deleteObject })
      .compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    setupSwagger(app);
    await app.init();
    for (const account of accounts) {
      const token = await app
        .get(TokenService)
        .issue(account.id, { method: 'password', claims: { sessionKey: randomUUID() } });
      tokens.set(account.roles[0].role, token.accessToken);
    }
  });
  afterAll(async () => {
    await app?.close();
  });
  beforeEach(() => {
    vi.resetAllMocks();
    enrollment.findFirst.mockResolvedValue({ id: randomUUID() });
  });

  function get(path: string, role?: Role) {
    const req = request(app.getHttpServer()).get(path);
    if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
    return req;
  }
  const content='/api/v1/courses/'+courseId+'/content';
  it('protects the content editor and checks enrollment for document downloads',async()=>{
    await get(content, Role.STUDENT).expect(403);
    enrollment.findFirst.mockResolvedValue(null);
    await get(content+'/'+lessonId+'/documents/'+randomUUID(), Role.STUDENT).expect(403);
    expect(lesson.findUnique).not.toHaveBeenCalled();
  });
  it('saves scoped documents with a multipart lesson',async()=>{
    const createMany=vi.fn().mockResolvedValue({count:1});
    prisma.$transaction.mockImplementationOnce(async work=>work({
      course:{findUnique:async()=>({exam_type_id:randomUUID()})},
      lesson:{findMany:async()=>[],create:async()=>({id:lessonId})},
      mediaAsset:{createMany:vi.fn()},lessonDocument:{createMany},
    }));
    await request(app.getHttpServer()).post(content).auth(tokens.get(Role.ADMIN)!,{type:'bearer'})
      .field('lesson',JSON.stringify({title:'Reading',contentMd:'Practice',position:1}))
      .attach('files',Buffer.from('%PDF-1.4\n%%EOF'),'reading.pdf').expect(201,{id:lessonId});
    expect(putObject).toHaveBeenCalledTimes(1);
    expect(createMany.mock.calls[0][0].data[0]).toMatchObject({lesson_id:lessonId,name:'reading.pdf'});
  });
  it('rejects fake PDFs before storage',async()=>{
    await request(app.getHttpServer()).post(content).auth(tokens.get(Role.ADMIN)!,{type:'bearer'})
      .field('lesson',JSON.stringify({title:'Test',contentMd:'Practice',position:1}))
      .attach('files',Buffer.from('invalid'),'test.pdf').expect(400);
    expect(putObject).not.toHaveBeenCalled()
  });
  it('orders student summaries without loading the Markdown or attachments', async () => {
    lesson.findMany.mockResolvedValue([summary]);
    await get(student, Role.STUDENT).expect(200, [summary]);
    expect(lesson.findMany).toHaveBeenCalledWith({
      where: { course_id: courseId },
      orderBy: { position: 'asc' },
      select: {
        id: true,
        course_id: true,
        title: true,
        position: true,
        is_required: true,
      },
    });
  });
  it('returns an empty list for an enrolled course without lessons', async () => {
    lesson.findMany.mockResolvedValue([]);
    await get(student, Role.STUDENT).expect(200, []);
  });
  it('returns ordered admin summaries including timestamps', async () => {
    const rows = [{ ...summary, ...dates }];
    course.findUnique.mockResolvedValue({ lessions: rows });
    await get(admin, Role.ADMIN).expect(200, rows);
    expect(course.findUnique).toHaveBeenCalledWith({
      where: { id: courseId },
      select: {
        lessions: {
          orderBy: { position: 'asc' },
          select: {
            id: true,
            course_id: true,
            title: true,
            position: true,
            is_required: true,
            created_at: true,
            updated_at: true,
          },
        },
      },
    });
    expect(enrollment.findFirst).not.toHaveBeenCalled();
  });
  it('distinguishes an empty course from a missing one for admins', async () => {
    course.findUnique
      .mockResolvedValueOnce({ lessions: [] })
      .mockResolvedValueOnce(null);
    await get(admin, Role.ADMIN).expect(200, []);
    await get(admin, Role.ADMIN).expect(404);
  });

  it.each([student, student + '/' + lessonId])(
    'requires the signed-in student to have access to this course: %s',
    async (path) => {
      enrollment.findFirst.mockResolvedValue(null);
      await get(path, Role.STUDENT).expect(403);
      expect(enrollment.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            user_id: accounts[1].id,
            course_id: courseId,
            status: { in: ['active', 'completed'] },
            course: { status: 'published', exam_type: { status: 'active' } },
          },
        }),
      );
      expect(lesson.findMany).not.toHaveBeenCalled();
      expect(lesson.findUnique).not.toHaveBeenCalled();
    },
  );

  function mockAccess(status: string, courseStatus: string, examStatus: string) {
    const row = { id: randomUUID() };
    enrollment.findFirst.mockImplementation(async ({ where }) =>
      where.status.in.includes(status) &&
      where.course.status === courseStatus &&
      where.course.exam_type.status === examStatus
        ? row
        : null,
    );
    lesson.findMany.mockResolvedValue([summary]);
    lesson.findUnique.mockResolvedValue(detail);
  }

  it.each([
    ['active', 'published', 'active', 200],
    ['completed', 'published', 'active', 200],
    ['cancelled', 'published', 'active', 403],
    ['active', 'draft', 'active', 403],
    ['completed', 'archived', 'active', 403],
    ['active', 'published', 'inactive', 403],
  ] as const)(
    'checks enrollment %s, course %s and exam type %s on both routes',
    async (status, courseStatus, examStatus, expected) => {
      mockAccess(status, courseStatus, examStatus);
      const list = await get(student, Role.STUDENT).expect(expected);
      const item = await get(student + '/' + lessonId, Role.STUDENT).expect(expected);
      if (expected === 200) {
        expect(list.body).toEqual([summary]);
        expect(item.body).toEqual(detail);
      } else {
        expect(lesson.findMany).not.toHaveBeenCalled();
        expect(lesson.findUnique).not.toHaveBeenCalled();
      }
    },
  );

  it('rechecks access after cancellation with the same token', async () => {
    mockAccess('active', 'published', 'active');
    enrollment.updateMany.mockImplementation(async ({ data }) => {
      mockAccess(data.status, 'published', 'active');
      return { count: 1 };
    });
    await get(student, Role.STUDENT).expect(200);
    await request(app.getHttpServer())
      .delete('/api/v1/enrollments/' + courseId)
      .set('Authorization', 'Bearer ' + tokens.get(Role.STUDENT))
      .expect(204);
    await get(student, Role.STUDENT).expect(403);
    await get(student + '/' + lessonId, Role.STUDENT).expect(403);
    expect(lesson.findMany).toHaveBeenCalledTimes(1);
    expect(lesson.findUnique).not.toHaveBeenCalled();
  });

  it('reads access and lesson data from the same transaction', async () => {
    prisma.$transaction.mockImplementationOnce(async (work) =>
      work({
        enrollment: { findFirst: async () => ({ id: randomUUID() }) },
        lesson: { findUnique: async () => detail },
      }),
    );
    await get(student + '/' + lessonId, Role.STUDENT).expect(200, detail);
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: 'RepeatableRead',
    });
    expect(enrollment.findFirst).not.toHaveBeenCalled();
    expect(lesson.findUnique).not.toHaveBeenCalled();
  });

  describe.each([
    { base: student, role: Role.STUDENT },
    { base: admin, role: Role.ADMIN },
  ])('$role reads', ({ base, role }) => {
    const path = base + '/' + lessonId;
    it('loads the scoped lesson and role-specific fields', async () => {
      const isAdmin = role === Role.ADMIN;
      const row = isAdmin ? { ...detail, ...dates } : {...detail,documents:[]};
      lesson.findUnique.mockResolvedValue(row);
      await get(path, role).expect(200, row);
      const args = lesson.findUnique.mock.calls[0][0];
      expect(args.where).toEqual({
        id_course_id: { id: lessonId, course_id: courseId },
      });
      expect(args.select.media.select).toEqual({
        kind: true, mime_type: true, duration_ms: true, status: true,
      });
      if (!isAdmin) expect(args.select.documents.select).toEqual({id:true,name:true,size:true});
      expect(Object.keys(args.select).sort()).toEqual(Object.keys(row).sort());
      if (isAdmin) expect(enrollment.findFirst).not.toHaveBeenCalled();
    });
    it('cannot read a lesson through another course', async () => {
      const otherCourse = randomUUID();
      lesson.findUnique.mockImplementation(async ({ where }) =>
        where.id_course_id.course_id === courseId ? detail : null,
      );
      await get(path.replace(courseId, otherCourse), role).expect(404);
    });
    it('rejects malformed course and lesson identifiers', async () => {
      await get(base.replace(courseId, 'invalid'), role).expect(400);
      await get(base + '/bad', role).expect(400);
      expect(lesson.findUnique).not.toHaveBeenCalled();
      expect(course.findUnique).not.toHaveBeenCalled();
    });
    it.each(['', '/' + lessonId])('protects the route %s', async (suffix) => {
      await get(base + suffix).expect(401);
      await get(
        base + suffix,
        role === Role.ADMIN ? Role.STUDENT : Role.TEACHER,
      ).expect(403);
    });
    it('documents both routes with bearer auth and the right response fields', async () => {
      const { body } = await get('/api/docs-json').expect(200);
      const url = base.replace(courseId, '{courseId}');
      for (const suffix of ['', '/{lessonId}']) {
        const op = body.paths[url + suffix].get;
        expect(op.security).toEqual([{ bearer: [] }]);
        expect(Object.keys(op.responses)).toEqual(
          expect.arrayContaining(['200', '400', '401', '403']),
        );
        const schema = op.responses[200].content['application/json'].schema;
        const props = suffix ? schema.properties : schema.items.properties;
        expect('content_md' in props).toBe(Boolean(suffix));
        expect('updated_at' in props).toBe(role === Role.ADMIN);
        expect(op.parameters).toHaveLength(suffix ? 2 : 1);
      }
    });
  });
  describe('lesson media URL', () => {
    const path = student + '/' + lessonId + '/media-url';
    it('signs only the file attached to this lesson', async () => {
      const result = { url: 'https://storage.example/video', expires_in: 900 };
      lesson.findUnique.mockResolvedValue({
        media: {
          status: 'ready', kind: 'video', mime_type: 'video/mp4',
          object_key: 'videos/course.mp4',
        },
      });
      signReadUrl.mockResolvedValue(result);
      await get(path + '?key=other.mp4', Role.STUDENT)
        .expect('Cache-Control', 'private, no-store')
        .expect(200, result);
      expect(lesson.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id_course_id: { id: lessonId, course_id: courseId } },
        }),
      );
      expect(signReadUrl).toHaveBeenCalledExactlyOnceWith('videos/course.mp4');
    });
    it('requires a student session', async () => {
      await get(path).expect(401);
      await get(path, Role.TEACHER).expect(403);
      expect(signReadUrl).not.toHaveBeenCalled();
    });
    it('rejects invalid IDs', async () => {
      await get(student + '/bad/media-url', Role.STUDENT).expect(400);
    });
    it('denies access without enrollment', async () => {
      enrollment.findFirst.mockResolvedValue(null);
      await get(path, Role.STUDENT).expect(403);
      expect(lesson.findUnique).not.toHaveBeenCalled();
      expect(signReadUrl).not.toHaveBeenCalled();
    });
    it.each([
      null,
      { media: null },
      { media: { status: 'ready', kind: 'audio', mime_type: 'video/mp4', object_key: 'videos/a' } },
      { media: { status: 'pending', object_key: 'videos/a' } },
    ])('does not sign unavailable media %#', async (row) => {
      lesson.findUnique.mockResolvedValue(row);
      await get(path, Role.STUDENT).expect(404);
      expect(signReadUrl).not.toHaveBeenCalled();
    });
  });
});

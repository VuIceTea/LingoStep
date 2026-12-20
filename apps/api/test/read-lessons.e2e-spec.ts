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
  const lesson = { findMany: vi.fn(), findUnique: vi.fn() };
  const enrollment = { findFirst: vi.fn() };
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
    $transaction: async (work: (tx: object) => Promise<unknown>) =>
      work({
        session: { upsert: async () => ({ id: randomUUID() }) },
        refreshToken: { create: async () => ({}) },
      }),
  };
  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api/v1');
    setupSwagger(app);
    await app.init();
    for (const account of accounts) {
      const token = await app
        .get(TokenService)
        .issue(account.id, { method: 'password' });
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

  describe.each([
    { base: student, role: Role.STUDENT },
    { base: admin, role: Role.ADMIN },
  ])('$role reads', ({ base, role }) => {
    const path = base + '/' + lessonId;
    it('loads the scoped lesson and role-specific fields', async () => {
      const isAdmin = role === Role.ADMIN;
      const row = isAdmin ? { ...detail, ...dates } : detail;
      lesson.findUnique.mockResolvedValue(row);
      await get(path, role).expect(200, row);
      const args = lesson.findUnique.mock.calls[0][0];
      expect(args.where).toEqual({
        id_course_id: { id: lessonId, course_id: courseId },
      });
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
});

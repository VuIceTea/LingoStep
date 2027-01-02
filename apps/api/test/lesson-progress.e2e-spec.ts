import { httpFixture, securityFixture } from './fixtures.js';
import { randomUUID } from 'node:crypto';
import { TokenService } from '@nestjs/authentication';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { Role } from '../src/common/enums/role.enum.js';
import { setupSwagger } from '../src/config/swagger.config.js';
import { learningDashboard } from '../src/lessons/dto/dashboard.response.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

import {
  courseProgress,
  courseResume,
  lessonView,
} from '../src/lessons/dto/course-progress.response.js';

describe('Lesson progress (e2e)', () => {
  let app: INestApplication<App>;
  const courseId = randomUUID(),
    lessonId = randomUUID();

  const enrollmentId = randomUUID(),
    other = randomUUID();
  const progress = '/api/v1/courses/' + courseId + '/progress';
  const complete =
    '/api/v1/courses/' + courseId + '/lessons/' + lessonId + '/complete';
  const resume = progress.replace('/progress', '/resume');
  const view = complete.replace('/complete', '/view');
  const accounts = [Role.ADMIN, Role.STUDENT, Role.TEACHER].map((role) => ({
    id: randomUUID(),
    email: role + '@example.com',
    display_name: role,
    roles: [{ role }],
    status: 'active',
    email_verified_at: null,
  }));
  const tokens = new Map<Role, string>();

  const enrollment = { findMany: vi.fn(), findFirst: vi.fn(), update: vi.fn() };
  const lessonProgress = { upsert: vi.fn() };
  const prisma = {
    user: {
      findFirst: async ({ where }: { where: { id: string; status: string } }) =>
        accounts.find((a) => a.id === where.id && a.status === where.status) ??
        null,
    },
    $transaction: vi.fn(async (work: (tx: object) => Promise<unknown>) =>
      work({
        enrollment,
        lessonProgress,
        session: { upsert: async () => ({ id: randomUUID() }) },
        refreshToken: { create: async () => ({}) },
      }),
    ),
  };
  beforeAll(async () => {
    const mod = await httpFixture(Test.createTestingModule({ imports: [AppModule] }))
      .overrideProvider(PrismaService)
      .useValue(Object.assign(prisma, securityFixture(), { permissionRevision: { findFirst: async () => null } }))
      .compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api/v1');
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

  function call(path: string, role: Role | null = Role.STUDENT) {
    const client = request(app.getHttpServer());
    const req =
      path === progress || path === resume
        ? client.get(path)
        : client.put(path);
    if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
    return req;
  }
  function fixture(required = [true, true], finalTest: string | null = null) {
    const row = {
      id: enrollmentId,
      course_id: courseId,
      status: 'active',
      completed_at: null as Date | null,
      course: {
        final_test_id: finalTest,
        lessions: required.map((is_required, i) => ({
          id: i ? other : lessonId,
          title: 'Lesson ' + (i + 1),
          position: i + 1,
          is_required,
        })),
      },
      lessonProgresses: [] as {
        lesson_id: string;
        completed_at: Date | null;
        status: string;
        last_viewed_at: Date;
      }[],
    };
    enrollment.findFirst.mockImplementation(async ({ select }) => {
      const result = structuredClone(row);
      const lessonFilter = select.course.select.lessions.where;
      if (lessonFilter)
        result.course.lessions = result.course.lessions.filter(
          (l) => l.id === lessonFilter.id,
        );
      const history = select.lessonProgresses;
      if (history?.where)
        result.lessonProgresses = result.lessonProgresses.filter(
          (l) => l.status === history.where.status,
        );
      if (history?.orderBy)
        result.lessonProgresses.sort(
          (a, b) => b.last_viewed_at.getTime() - a.last_viewed_at.getTime(),
        );
      return result;
    });
    lessonProgress.upsert.mockImplementation(
      async ({ create, update, where }) => {
        let saved = row.lessonProgresses.find(
          (l) => l.lesson_id === where.enrollment_id_lesson_id.lesson_id,
        );
        if (saved) Object.assign(saved, update);
        else {
          saved = {
            lesson_id: create.lesson_id,
            status: create.status,
            completed_at: create.completed_at,
            last_viewed_at: create.last_viewed_at,
          };
          row.lessonProgresses.push(saved);
        }
        return structuredClone(saved);
      },
    );
    enrollment.update.mockImplementation(async ({ data }) =>
      Object.assign(row, data),
    );
    return row;
  }
  beforeEach(() => {
    vi.resetAllMocks();
    fixture();
  });
  it.each([progress, complete, view, resume])('protects %s', async (path) => {
    await call(path, null).expect(401);
    await call(path, Role.TEACHER).expect(403);
    await call(path, Role.ADMIN).expect(403);
    expect(enrollment.findFirst).not.toHaveBeenCalled();
    enrollment.findFirst.mockResolvedValue(null);
    await call(path).expect(403);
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
    expect(lessonProgress.upsert).not.toHaveBeenCalled();
  });
  it('rejects invalid or foreign lessons before writing', async () => {
    await call(complete.replace(lessonId, 'bad')).expect(400);
    await call(complete.replace(lessonId, randomUUID())).expect(404);
    expect(lessonProgress.upsert).not.toHaveBeenCalled();
  });
  it('persists progress for the authenticated enrollment and reads it back', async () => {
    const { body } = await call(complete).expect(200);
    expect(courseProgress.parse(body)).toEqual(body);
    expect(body).toMatchObject({
      status: 'active',
      completed_lessons: 1,
      total_lessons: 2,
      progress_percent: 50,
      completed_at: null,
    });
    expect(lessonProgress.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          enrollment_id_lesson_id: {
            enrollment_id: enrollmentId,
            lesson_id: lessonId,
          },
        },
        create: expect.objectContaining({
          course_id: courseId,
          enrollment_id: enrollmentId,
          lesson_id: lessonId,
          status: 'completed',
        }),
        update: expect.objectContaining({
          status: 'completed',
          completed_at: expect.any(Date),
        }),
      }),
    );
    await call(progress).expect(200, body);
    expect(enrollment.update).not.toHaveBeenCalled();
  });
  it('completes once on the last required lesson and preserves both timestamps', async () => {
    fixture([true, false]);
    const { body } = await call(complete).expect(200);
    expect(body).toMatchObject({
      progress_percent: 100,
      status: 'completed',
      completed_at: expect.any(String),
      completed_lessons: 1,
    });
    await call(complete).expect(200, body);
    expect(lessonProgress.upsert).toHaveBeenCalledTimes(1);
    expect(enrollment.update).toHaveBeenCalledTimes(1);
    expect(enrollment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: enrollmentId, status: 'active' },
        data: expect.objectContaining({
          status: 'completed',
          completed_at: expect.any(Date),
        }),
      }),
    );
  });
  it('counts optional work separately when a required lesson remains', async () => {
    fixture([false, true]);
    const { body } = await call(complete).expect(200);
    expect(body).toMatchObject({
      completed_lessons: 1,
      progress_percent: 0,
      status: 'active',
    });
  });
  it('counts all lessons when none are required', async () => {
    fixture([false, false]);
    expect((await call(complete).expect(200)).body.progress_percent).toBe(50);
    const { body } = await call(complete.replace(lessonId, other)).expect(200);
    expect(body).toMatchObject({ progress_percent: 100, status: 'completed' });
  });
  it('does not complete a course that still requires a final test', async () => {
    fixture([true], randomUUID());
    const { body } = await call(complete).expect(200);
    expect(body).toMatchObject({
      progress_percent: 100,
      status: 'active',
      has_final_test: true,
    });
    expect(enrollment.update).not.toHaveBeenCalled();
  });
  it('returns zero for an empty course without writing', async () => {
    fixture([]);
    const { body } = await call(progress).expect(200);
    expect(body).toMatchObject({
      progress_percent: 0,
      lessons: [],
      status: 'active',
    });
    expect(enrollment.update).not.toHaveBeenCalled();
  });

  it('starts with the first lesson and does not write on GET', async () => {
    const { body } = await call(resume).expect(200);
    expect(courseResume.parse(body)).toEqual(body);
    expect(body).toMatchObject({
      last_viewed: null,
      resume_lesson: { id: lessonId, position: 1 },
    });
    expect(lessonProgress.upsert).not.toHaveBeenCalled();
  });
  it('records the viewed lesson without marking it complete', async () => {
    const { body } = await call(view.replace(lessonId, other)).expect(200);
    const seen = lessonView.parse(body);
    expect(lessonProgress.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          enrollment_id: enrollmentId,
          course_id: courseId,
          lesson_id: other,
          status: 'in_progress',
          completed_at: null,
        }),
        update: { last_viewed_at: expect.any(Date) },
      }),
    );
    expect((await call(resume).expect(200)).body).toMatchObject({
      last_viewed: seen,
      resume_lesson: { id: other },
    });
    expect((await call(progress).expect(200)).body.progress_percent).toBe(0);
    await call(complete.replace(lessonId, other)).expect(200);
    expect((await call(resume).expect(200)).body.resume_lesson.id).toBe(
      lessonId,
    );
  });
  it('resumes the most recent unfinished lesson and keeps completed work on review', async () => {
    const row = fixture();
    await call(view).expect(200);
    row.lessonProgresses[0].last_viewed_at = new Date(0);
    await call(view.replace(lessonId, other)).expect(200);
    expect((await call(resume).expect(200)).body.resume_lesson.id).toBe(other);
    const finished = await call(complete.replace(lessonId, other)).expect(200);
    await call(view.replace(lessonId, other)).expect(200);
    await call(progress).expect(200, finished.body);
    expect((await call(resume).expect(200)).body).toMatchObject({
      last_viewed: { lesson_id: other },
      resume_lesson: { id: lessonId },
    });
  });
  it('returns null for empty and fully finished courses', async () => {
    fixture([]);
    expect((await call(resume).expect(200)).body.resume_lesson).toBeNull();
    fixture([true]);
    await call(complete).expect(200);
    expect((await call(resume).expect(200)).body.resume_lesson).toBeNull();
  });
  it('does not record malformed or foreign lesson IDs', async () => {
    await call(view.replace(lessonId, 'bad')).expect(400);
    await call(view.replace(lessonId, randomUUID())).expect(404);
    expect(lessonProgress.upsert).not.toHaveBeenCalled();
  });
  it('documents resume and view', async () => {
    const { body } = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);
    const base = '/api/v1/courses/{courseId}';
    expect(body.paths[base + '/resume'].get.security).toEqual([{ bearer: [] }]);
    expect(body.paths[base + '/lessons/{lessonId}/view'].put.security).toEqual([
      { bearer: [] },
    ]);
  });
  it('documents progress and completion', async () => {
    const { body } = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);
    const base = '/api/v1/courses/{courseId}';
    for (const op of [
      body.paths[base + '/progress'].get,
      body.paths[base + '/lessons/{lessonId}/complete'].put,
    ]) {
      expect(op.security).toEqual([{ bearer: [] }]);
      expect(
        op.responses['200'].content['application/json'].schema.properties
          .progress_percent,
      ).toBeDefined();
    }
  });

  describe('GET /me/dashboard', () => {
    const url = '/api/v1/me/dashboard';
    function dashboard(role: Role | null = Role.STUDENT) {
      const req = request(app.getHttpServer()).get(url);
      if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
      return req;
    }
    const where = {
      user_id: accounts[1].id,
      status: { in: ['active', 'completed'] },
      course: { status: 'published', exam_type: { status: 'active' } },
    };
    it.each([
      [null, 401],
      [Role.ADMIN, 403],
      [Role.TEACHER, 403],
    ] as const)('denies %s', async (role, code) => {
      await dashboard(role).expect(code);
      expect(enrollment.findMany).not.toHaveBeenCalled();
    });
    it('returns zero totals without fetching lesson details for an empty account', async () => {
      enrollment.findMany.mockResolvedValue([]);
      await dashboard().expect(200, {
        total_courses: 0,
        active_courses: 0,
        completed_courses: 0,
        completed_lessons: 0,
        recent_courses: [],
      });
      expect(enrollment.findMany).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ where }),
      );
    });
    it('counts all accessible enrollments but loads only five recent courses in activity order', async () => {
      const rows = Array.from({ length: 6 }, (_, i) => ({
        id: randomUUID(),
        course_id: randomUUID(),
        status: i === 0 ? 'completed' : 'active',
        enrolled_at: new Date(1000 + i),
        _count: { lessonProgresses: i === 0 ? 2 : 0 },
        lessonProgresses:
          i === 1
            ? [
                {
                  lesson_id: lessonId,
                  status: 'in_progress',
                  last_viewed_at: new Date(5000),
                },
              ]
            : [],
        course: {
          title: 'Course ' + i,
          slug: 'course-' + i,
          lessions: [
            { id: lessonId, title: 'Intro', position: 1, is_required: true },
          ],
        },
      }));
      const expected = [1, 5, 4, 3, 2].map((i) => rows[i]);
      enrollment.findMany
        .mockResolvedValueOnce(rows)
        .mockResolvedValueOnce(rows.slice(1));
      const { body } = await dashboard().expect(200);
      expect(learningDashboard.parse(body)).toEqual(body);
      expect(body).toMatchObject({
        total_courses: 6,
        active_courses: 5,
        completed_courses: 1,
        completed_lessons: 2,
      });
      expect(
        body.recent_courses.map((c: { course_id: string }) => c.course_id),
      ).toEqual(expected.map((r) => r.course_id));
      expect(body.recent_courses[1]).toMatchObject({
        last_viewed: null,
        resume_lesson: { id: lessonId },
        progress_percent: 0,
      });
      expect(enrollment.findMany).toHaveBeenCalledTimes(2);
      expect(
        enrollment.findMany.mock.calls[0][0].select._count.select
          .lessonProgresses.where,
      ).toEqual({ status: 'completed' });
      expect(enrollment.findMany.mock.calls[1][0].where).toEqual({
        ...where,
        id: { in: expected.map((r) => r.id) },
      });
    });
    it('matches progress and resume after completing a required lesson', async () => {
      const row = fixture([true, false]);
      await call(complete).expect(200);
      const stats = await call(progress).expect(200);
      const next = await call(resume).expect(200);
      enrollment.findMany
        .mockResolvedValueOnce([{ ...row, _count: { lessonProgresses: 1 } }])
        .mockResolvedValueOnce([
          { ...row, course: { ...row.course, title: 'TOEIC', slug: 'toeic' } },
        ]);
      const { body } = await dashboard().expect(200);
      expect(body.recent_courses[0]).toEqual({
        ...next.body,
        title: 'TOEIC',
        slug: 'toeic',
        status: 'completed',
        progress_percent: stats.body.progress_percent,
      });
      expect(body.completed_lessons).toBe(1);
    });
    it('documents the authenticated dashboard', async () => {
      const { body } = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      const op = body.paths[url].get;
      expect(op.security).toEqual([{ bearer: [] }]);
      expect(Object.keys(op.responses)).toEqual(['200', '401', '403']);
    });
  });
});

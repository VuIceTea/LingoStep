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

import { courseProgress } from '../src/lessons/dto/course-progress.response.js';

describe('Lesson progress (e2e)', () => {
  let app: INestApplication<App>;
  const courseId = randomUUID(),
    lessonId = randomUUID();

  const enrollmentId = randomUUID(),
    other = randomUUID();
  const progress = '/api/v1/courses/' + courseId + '/progress';
  const complete =
    '/api/v1/courses/' + courseId + '/lessons/' + lessonId + '/complete';
  const accounts = [Role.ADMIN, Role.STUDENT, Role.TEACHER].map((role) => ({
    id: randomUUID(),
    email: role + '@example.com',
    display_name: role,
    roles: [{ role }],
    status: 'active',
    email_verified_at: null,
  }));
  const tokens = new Map<Role, string>();

  const enrollment = { findFirst: vi.fn(), update: vi.fn() };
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

  function call(path: string, role: Role | null = Role.STUDENT) {
    const client = request(app.getHttpServer());
    const req = path === progress ? client.get(path) : client.put(path);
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
          is_required,
        })),
      },
      lessonProgresses: [] as { lesson_id: string; completed_at: Date }[],
    };
    enrollment.findFirst.mockImplementation(async () => structuredClone(row));
    lessonProgress.upsert.mockImplementation(async ({ create }) => {
      const saved = {
        lesson_id: create.lesson_id,
        completed_at: create.completed_at,
      };
      row.lessonProgresses.push(saved);
      return saved;
    });
    enrollment.update.mockImplementation(async ({ data }) =>
      Object.assign(row, data),
    );
    return row;
  }
  beforeEach(() => {
    vi.resetAllMocks();
    fixture();
  });
  it.each([progress, complete])('protects %s', async (path) => {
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
  it('documents the two student routes', async () => {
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
});

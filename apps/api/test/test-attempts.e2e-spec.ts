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
import { PrismaService } from '../src/prisma/prisma.service.js';
import { Role } from '../src/common/enums/role.enum.js';

describe('Attempt lifecycle (e2e)', () => {
  let app: INestApplication<App>, token: string, otherToken: string;
  const owner = randomUUID(),
    other = randomUUID(),
    testId = randomUUID(),
    version = randomUUID(),
    section = randomUUID(),
    question = randomUUID(),
    id = randomUUID();
  const accounts = [owner, other].map((x) => ({
    id: x,
    status: 'active',
    roles: [{ role: Role.STUDENT }],
  }));
  let attempt: any, answers: Map<string, any>;
  const tx = {
    session: { upsert: async () => ({ id: randomUUID() }) },
    refreshToken: { create: async () => ({}) },
    $queryRaw: vi.fn(async (_sql: unknown, ...args: unknown[]) =>
      attempt && args[0] === id && args[1] === attempt.user_id ? [{ id }] : [],
    ),
    testVersion: {
      findFirst: vi.fn(async () => ({
        id: version,
        duration_seconds: 600,
        testSections: [{ id: section, suggested_seconds: 60 }],
      })),
    },
    attempt: {
      findUnique: vi.fn(async ({ where, select }: any) => {
        if (!attempt) return null;
        const uid = where.user_id ?? where.user_id_client_request_id?.user_id;
        if (uid !== attempt.user_id) return null;
        if (where.id && where.id !== id) return null;
        if (
          where.user_id_client_request_id &&
          where.user_id_client_request_id.client_request_id !==
            attempt.client_request_id
        )
          return null;
        if (
          select.testVersion?.select?.test_id &&
          !select.attemptSections?.select?.testSection
        )
          return {
            ...attempt,
            testVersion: { test_id: testId },
            attemptSections: [{ section_id: section }],
          };
        if (select.attemptSections)
          return {
            ...attempt,
            attemptSections: [
              {
                section_id: section,
                testSection: {
                  id: section,
                  position: 1,
                  questionGroups: [
                    {
                      id: 'group',
                      questions: [
                        {
                          id: question,
                          type: 'choice',
                          subtype: 'single',
                          choice_config: { choices: ['A', 'B'] },
                          image_id: null,
                        },
                      ],
                    },
                  ],
                },
              },
            ],
            testVersion: {
              title_snapshot: 'Test',
              test_id: testId,
              test: { exam_type: { code: 'TOEIC' } },
            },
          };
        return attempt;
      }),
      create: vi.fn(async ({ data }: any) => {
        attempt = {
          ...data,
          id,
          revision: 1,
          submitted_at: null,
          completion_reason: null,
        };
        return attempt;
      }),
      update: vi.fn(async ({ data }: any) => {
        if (data.revision) attempt.revision++;
        for (const [k, v] of Object.entries(data))
          if (k !== 'revision') attempt[k] = v;
        return attempt;
      }),
    },
    question: {
      findFirst: vi.fn(async ({ where }: any) =>
        where.id === question &&
        where.test_version_id === version &&
        where.section_id.in.includes(section)
          ? {
              id: question,
              section_id: section,
              type: 'choice',
              subtype: 'single',
              choice_config: { choices: ['A', 'B'] },
            }
          : null,
      ),
    },
    attemptAnswer: {
      upsert: vi.fn(async ({ create, update }: any) => {
        answers.set(create.question_id, {
          question_id: create.question_id,
          ...(answers.has(create.question_id) ? update : create),
        });
        return {};
      }),
      findMany: vi.fn(async () => Array.from(answers.values())),
    },
  };
  const prisma = {
    ...tx,
    user: {
      findFirst: async ({ where }: any) =>
        accounts.find((a) => a.id === where.id && a.status === where.status) ??
        null,
    },
    $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx),
  };
  beforeAll(async () => {
    const mod = await httpFixture(Test.createTestingModule({ imports: [AppModule] }))
      .overrideProvider(PrismaService)
      .useValue(Object.assign(prisma, securityFixture(), { permissionRevision: { findFirst: async () => null } }))
      .compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    const tokens = app.get(TokenService);
    token = (
      await tokens.issue(owner, {
        method: 'password',
        claims: { sessionKey: randomUUID() },
      })
    ).accessToken;
    otherToken = (
      await tokens.issue(other, {
        method: 'password',
        claims: { sessionKey: randomUUID() },
      })
    ).accessToken;
  });
  afterAll(async () => app?.close());
  beforeEach(() => {
    attempt = null;
    answers = new Map();
    vi.clearAllMocks();
  });
  const base = '/api/v1/test-attempts';
  const auth = (r: request.Test, t = token) =>
    r.set('Authorization', 'Bearer ' + t);
  it('starts, saves, resumes, submits and rejects later writes', async () => {
    const dto = { mode: 'full', testId, clientRequestId: randomUUID() };
    const started = await auth(request(app.getHttpServer()).post(base))
      .send(dto)
      .expect(201);
    expect(started.body.id).toBe(id);
    await auth(request(app.getHttpServer()).post(base)).send(dto).expect(201);
    expect(tx.attempt.create).toHaveBeenCalledTimes(1);
    const path = base + '/' + id;
    const content = await auth(
      request(app.getHttpServer()).get(path + '/content'),
    ).expect(200);
    expect(JSON.stringify(content.body)).not.toContain('answerKeys');
    const batch = {
      revision: 1,
      answers: [
        { questionId: question, answer: { type: 'choice', indexes: [1] } },
      ],
    };
    const saved = await auth(
      request(app.getHttpServer()).patch(path + '/answers'),
    )
      .send(batch)
      .expect(200);
    expect(saved.body.revision).toBe(2);
    await auth(request(app.getHttpServer()).patch(path + '/answers'))
      .send(batch)
      .expect(409);
    const resumed = await auth(
      request(app.getHttpServer()).get(path + '/resume'),
    ).expect(200);
    expect(resumed.body.answers[0].answer).toEqual({
      type: 'choice',
      indexes: [1],
    });
    const submitted = await auth(
      request(app.getHttpServer()).post(path + '/submit'),
    ).expect(200);
    expect(submitted.body).toMatchObject({
      status: 'submitted',
      completion_reason: 'manual',
    });
    await auth(request(app.getHttpServer()).post(path + '/submit')).expect(200);
    await auth(request(app.getHttpServer()).patch(path + '/answers'))
      .send({ ...batch, revision: 2 })
      .expect(409);
    await auth(request(app.getHttpServer()).get(path + '/resume')).expect(409);
  });
  it('protects all attempt data from another student', async () => {
    await auth(request(app.getHttpServer()).post(base))
      .send({ mode: 'full', testId, clientRequestId: randomUUID() })
      .expect(201);
    const path = base + '/' + id;
    await request(app.getHttpServer())
      .get(path + '/resume')
      .expect(401);
    for (const suffix of ['/content', '/resume', '/time'])
      await auth(
        request(app.getHttpServer()).get(path + suffix),
        otherToken,
      ).expect(404);
    await auth(
      request(app.getHttpServer()).post(path + '/submit'),
      otherToken,
    ).expect(404);
  });
  it('records a late submission as timeout', async () => {
    await auth(request(app.getHttpServer()).post(base))
      .send({ mode: 'full', testId, clientRequestId: randomUUID() })
      .expect(201);
    attempt.deadline_at = new Date(0);
    await auth(
      request(app.getHttpServer()).get(base + '/' + id + '/resume'),
    ).expect(409);
    const res = await auth(
      request(app.getHttpServer()).post(base + '/' + id + '/expire'),
    ).expect(200);
    expect(res.body).toMatchObject({
      status: 'submitted',
      completion_reason: 'timeout',
    });
  });
});

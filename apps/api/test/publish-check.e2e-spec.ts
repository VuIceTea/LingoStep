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
import { testVersionDetail } from '../src/tests/dto/test-version.responses.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { publishCheckResponse } from '../src/tests/dto/publish-check.response.js';
describe('Test version publication', () => {
  let app: INestApplication<App>;
  const testId = randomUUID(),
    versionId = randomUUID(),
    sectionId = randomUUID(),
    groupId = randomUUID(),
    questionId = randomUUID();
  const path =
    '/api/v1/admin/tests/' +
    testId +
    '/versions/' +
    versionId +
    '/publish-check';
  const accounts = [Role.ADMIN, Role.STUDENT, Role.TEACHER].map((role) => ({
    id: randomUUID(),
    email: role + '@example.com',
    display_name: role,
    status: 'active',
    email_verified_at: null,
    roles: [{ role }],
  }));
  const tokens = new Map<Role, string>();

  const findUnique = vi.fn();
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

  const question = {
    id: questionId,
    type: 'choice',
    subtype: 'single',
    choice_config: { choices: ['a', 'b', 'c'] },
    answerKeys: [{ key_data: { correctIndexes: [0] } }],
    image_id: null,
    mediaAsset: null,
  };
  const group = {
    id: groupId,
    questions: [question],
    audio_id: null,
    mediaAsset: null,
  };
  const section = {
    id: sectionId,
    grading_mode: 'auto',
    questionGroups: [group],
  };
  const draft = {
    status: 'draft',
    test: { archived_at: null, exam_type: { status: 'active' } },
    testSections: [section],
  };
  function read(role: Role | null = Role.ADMIN, endpoint = path) {
    const req = request(app.getHttpServer()).get(endpoint);
    if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
    return req;
  }
  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (work) =>
      work({ testVersion: { findUnique } }),
    );
    findUnique.mockResolvedValue(draft);
  });
  async function check(row: object) {
    findUnique.mockResolvedValueOnce(row);
    const { body } = await read().expect(200);
    expect(publishCheckResponse.parse(body)).toEqual(body);
    expect(body.can_publish).toBe(body.issues.length === 0);
    expect(JSON.stringify(body)).not.toContain('correctIndexes');
    return body.issues.map((i: { code: string }) => i.code);
  }
  function withQuestion(changes: object, mode = 'auto') {
    return {
      ...draft,
      testSections: [
        {
          ...section,
          grading_mode: mode,
          questionGroups: [
            { ...group, questions: [{ ...question, ...changes }] },
          ],
        },
      ],
    };
  }
  it('checks the scoped version in one snapshot without publishing', async () => {
    await read().expect(200, {
      test_id: testId,
      version_id: versionId,
      can_publish: true,
      issues: [],
    });
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: 'RepeatableRead',
    });
    expect(findUnique.mock.calls[0][0].where).toEqual({
      id: versionId,
      test_id: testId,
    });
  });
  it.each([
    [null, 401],
    [Role.TEACHER, 403],
    [Role.STUDENT, 403],
  ] as const)('blocks %s', async (role, status) => {
    await read(role).expect(status);
    expect(findUnique).not.toHaveBeenCalled();
  });
  it('rejects invalid IDs and mismatched parents', async () => {
    for (const id of [testId, versionId])
      await read(Role.ADMIN, path.replace(id, 'bad')).expect(400);
    findUnique.mockResolvedValue(null);
    await read().expect(404);
  });
  it.each(['published', 'archived'])('rejects a %s version', async (status) => {
    expect(await check({ ...draft, status })).toEqual(['NOT_DRAFT']);
  });
  it('returns all test-level issues together', async () => {
    expect(
      await check({
        ...draft,
        test: { archived_at: new Date(), exam_type: { status: 'inactive' } },
        testSections: [],
      }),
    ).toEqual(['TEST_ARCHIVED', 'EXAM_TYPE_INACTIVE', 'NO_SECTIONS']);
  });
  it('reports empty sections and groups', async () => {
    expect(
      await check({
        ...draft,
        testSections: [
          { ...section, questionGroups: [] },
          {
            ...section,
            id: randomUUID(),
            questionGroups: [{ ...group, questions: [] }],
          },
        ],
      }),
    ).toEqual(['NO_GROUPS', 'NO_QUESTIONS']);
  });
  it('identifies missing answers and unavailable media at the right locations', async () => {
    const broken = withQuestion({ answerKeys: [], image_id: randomUUID() });
    const g = broken.testSections[0].questionGroups[0];
    Object.assign(g, {
      audio_id: randomUUID(),
      mediaAsset: { kind: 'audio', mime_type: 'audio/mpeg', status: 'pending' },
    });
    findUnique.mockResolvedValueOnce(broken);
    const { body } = await read().expect(200);
    const scope = { section_id: sectionId, group_id: groupId };
    expect(body.can_publish).toBe(false);
    expect(body.issues).toMatchObject([
      { ...scope, code: 'INVALID_AUDIO' },
      { ...scope, question_id: questionId, code: 'INVALID_IMAGE' },
      { ...scope, question_id: questionId, code: 'MISSING_ANSWER_KEY' },
    ]);
  });
  it('blocks unsupported formats even when marked ready', async () => {
    const row = withQuestion({
      image_id: randomUUID(),
      mediaAsset: { kind: 'image', mime_type: 'image/svg+xml', status: 'ready' },
    });
    Object.assign(row.testSections[0].questionGroups[0], {
      audio_id: randomUUID(),
      mediaAsset: { kind: 'audio', mime_type: 'audio/unknown', status: 'ready' },
    });
    expect(await check(row)).toEqual(['INVALID_AUDIO', 'INVALID_IMAGE']);
  });
  it('accepts ready audio and images', async () => {
    const valid = withQuestion({
      image_id: randomUUID(),
      mediaAsset: { kind: 'image', mime_type: 'image/png', status: 'ready' },
    });
    Object.assign(valid.testSections[0].questionGroups[0], {
      audio_id: randomUUID(),
      mediaAsset: { kind: 'audio', mime_type: 'audio/mpeg', status: 'ready' },
    });
    expect(await check(valid)).toEqual([]);
  });
  it.each([
    { correctIndexes: [3] },
    { correctIndexes: [0, 1] },
    { correctIndexes: [1, 1] },
    { acceptedAnswers: ['a'] },
    {},
  ])('rejects invalid keys %j', async (key_data) => {
    expect(await check(withQuestion({ answerKeys: [{ key_data }] }))).toEqual([
      'INVALID_ANSWER_KEY',
    ]);
  });
  it('validates multi-select keys and fill answers', async () => {
    expect(await check(withQuestion({ subtype: 'multiple' }))).toEqual([
      'INVALID_ANSWER_KEY',
    ]);
    expect(
      await check(
        withQuestion({
          subtype: 'multiple',
          answerKeys: [{ key_data: { correctIndexes: [0, 2] } }],
        }),
      ),
    ).toEqual([]);
    const fill = { type: 'fill_blank', subtype: 'text', choice_config: null };
    expect(await check(withQuestion(fill))).toEqual(['INVALID_ANSWER_KEY']);
    expect(
      await check(
        withQuestion({
          ...fill,
          answerKeys: [{ key_data: { acceptedAnswers: ['colour', 'color'] } }],
        }),
      ),
    ).toEqual([]);
  });
  it('requires manual grading for essays and no answer key', async () => {
    const essay = {
      type: 'essay',
      subtype: 'text',
      choice_config: null,
      answerKeys: [],
    };
    expect(await check(withQuestion(essay))).toEqual(['INVALID_GRADING_MODE']);
    expect(await check(withQuestion(essay, 'manual'))).toEqual([]);
  });
  it('rejects invalid choices and unknown grading modes', async () => {
    expect(await check(withQuestion({ choice_config: null }))).toEqual([
      'INVALID_QUESTION',
    ]);
    expect(await check(withQuestion({}, 'bad'))).toEqual([
      'INVALID_GRADING_MODE',
    ]);
  });
  it('documents the check', async () => {
    const { body } = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);
    const op =
      body.paths[
        '/api/v1/admin/tests/{testId}/versions/{versionId}/publish-check'
      ].get;
    expect(op.security).toEqual([{ bearer: [] }]);
    expect(Object.keys(op.responses)).toEqual([
      '200',
      '400',
      '401',
      '403',
      '404',
    ]);
  });

  describe('PATCH publish', () => {
    const endpoint = path.replace('publish-check', 'publish');
    const touch = vi.fn(),
      archive = vi.fn(),
      update = vi.fn();
    const tx = {
      test: { update: touch },
      testVersion: { findUnique, updateMany: archive, update },
    };
    function publish(role: Role | null = Role.ADMIN, route = endpoint) {
      const req = request(app.getHttpServer()).patch(route);
      if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
      return req;
    }
    beforeEach(() => {
      prisma.$transaction.mockImplementation(async (work) => work(tx));
      update.mockImplementation(async ({ data }) => ({
        id: versionId,
        test_id: testId,
        version_no: 2,
        title_snapshot: 'TOEIC',
        duration_seconds: 7200,
        scoring_config: {},
        created_at: new Date(),
        _count: { testSections: 1 },
        ...data,
      }));
    });
    it.each([0, 1])(
      'publishes atomically with %i previous live versions',
      async (count) => {
        archive.mockResolvedValue({ count });
        const { body } = await publish().expect(200);
        expect(testVersionDetail.parse(body)).toEqual(body);
        expect(body).toMatchObject({
          id: versionId,
          test_id: testId,
          status: 'published',
          published_at: expect.any(String),
        });
        expect(body.published_at).toBe(body.updated_at);
        expect(prisma.$transaction).toHaveBeenCalledExactlyOnceWith(
          expect.any(Function),
          { isolationLevel: 'Serializable' },
        );
        expect(findUnique).toHaveBeenCalledBefore(touch);
        expect(touch).toHaveBeenCalledBefore(archive);
        expect(archive).toHaveBeenCalledBefore(update);
        const time = new Date(body.published_at);
        expect(touch.mock.calls[0][0]).toMatchObject({
          where: { id: testId, archived_at: null },
          data: { updated_at: time },
        });
        expect(archive).toHaveBeenCalledExactlyOnceWith({
          where: { test_id: testId, status: 'published' },
          data: { status: 'archived', updated_at: time },
        });
        expect(update.mock.calls[0][0].where).toEqual({
          id: versionId,
          test_id: testId,
          status: 'draft',
        });
        expect(update.mock.calls[0][0].data).toEqual({
          status: 'published',
          published_at: time,
          updated_at: time,
        });
      },
    );
    it('rechecks the current draft even after a successful preview', async () => {
      await read().expect(200);
      findUnique.mockResolvedValueOnce(withQuestion({ answerKeys: [] }));
      const { body } = await publish().expect(409);
      expect(body).toMatchObject({
        statusCode: 409,
        can_publish: false,
        issues: [{ code: 'MISSING_ANSWER_KEY', question_id: questionId }],
      });
      expect(touch).not.toHaveBeenCalled();
      expect(archive).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
    });
    it.each(['published', 'archived'])(
      'refuses %s versions before archiving anything',
      async (status) => {
        findUnique.mockResolvedValue({ ...draft, status });
        const { body } = await publish().expect(409);
        expect(body.issues[0].code).toBe('NOT_DRAFT');
        expect(archive).not.toHaveBeenCalled();
      },
    );
    it('refuses archived tests and inactive exam types', async () => {
      findUnique.mockResolvedValue({
        ...draft,
        test: { archived_at: new Date(), exam_type: { status: 'inactive' } },
      });
      const { body } = await publish().expect(409);
      expect(body.issues).toMatchObject([
        { code: 'TEST_ARCHIVED' },
        { code: 'EXAM_TYPE_INACTIVE' },
      ]);
      expect(touch).not.toHaveBeenCalled();
    });
    it.each([
      [null, 401],
      [Role.STUDENT, 403],
      [Role.TEACHER, 403],
    ] as const)('blocks %s', async (role, status) => {
      await publish(role).expect(status);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it('rejects invalid UUIDs or a version outside the requested test', async () => {
      for (const id of [testId, versionId])
        await publish(Role.ADMIN, endpoint.replace(id, 'bad')).expect(400);
      expect(findUnique).not.toHaveBeenCalled();
      findUnique.mockResolvedValue(null);
      await publish().expect(404);
      expect(findUnique.mock.calls[0][0].where).toEqual({
        id: versionId,
        test_id: testId,
      });
      expect(touch).not.toHaveBeenCalled();
    });
    it.each(['P2034', 'P2025', 'P2002'])(
      'aborts the transaction on %s',
      async (code) => {
        const failure = new Prisma.PrismaClientKnownRequestError('mock', {
          code,
          clientVersion: Prisma.prismaVersion.client,
        });
        update.mockRejectedValue(failure);
        await publish().expect(409);
        await expect(prisma.$transaction.mock.results[0].value).rejects.toBe(
          failure,
        );
        expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      },
    );
    it('documents the admin endpoint without a request body', async () => {
      const { body } = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      const op =
        body.paths['/api/v1/admin/tests/{testId}/versions/{versionId}/publish']
          .patch;
      expect(op.security).toEqual([{ bearer: [] }]);
      expect(op.requestBody).toBeUndefined();
      expect(Object.keys(op.responses)).toEqual([
        '200',
        '400',
        '401',
        '403',
        '404',
        '409',
      ]);
    });
  });
});

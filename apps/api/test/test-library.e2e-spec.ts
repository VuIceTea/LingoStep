import { httpFixture, securityFixture } from './fixtures.js';
import { randomUUID } from 'node:crypto';
import {
  type INestApplication,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupSwagger } from '../src/config/swagger.config.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  publicTestDetail,
  publicTestPage,
} from '../src/tests/dto/public-test.dto.js';

describe('Public test library', () => {
  let app: INestApplication<App>;
  const url = '/api/v1/tests';
  const testId = randomUUID(),
    versionId = randomUUID(),
    first = randomUUID(),
    second = randomUUID();
  const exam_type = { id: randomUUID(), name: 'TOEIC', code: 'TOEIC' };
  const row = {
    id: versionId,
    title_snapshot: 'TOEIC 01',
    duration_seconds: 7200,
    published_at: new Date().toISOString(),
    test: { id: testId, slug: 'toeic-01', exam_type },
    _count: { testSections: 2, attempts: 7 },
  };
  const visible = {
    status: 'published',
    published_at: { not: null },
    test: { archived_at: null, exam_type: { status: 'active' } },
  };
  const testVersion = { findMany: vi.fn(), count: vi.fn(), findFirst: vi.fn() };
  const question = { groupBy: vi.fn() };
  const prisma = { $transaction: vi.fn() };
  beforeAll(async () => {
    const mod = await httpFixture(Test.createTestingModule({ imports: [AppModule] }))
      .overrideProvider(PrismaService)
      .useValue(Object.assign(prisma, securityFixture(), { permissionRevision: { findFirst: async () => null } }))
      .compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    setupSwagger(app);
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
  });
  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (work) =>
      work({ testVersion, question }),
    );
    testVersion.findMany.mockResolvedValue([]);
    testVersion.count.mockResolvedValue(0);
    question.groupBy.mockResolvedValue([]);
  });
  function get(path = url) {
    return request(app.getHttpServer()).get(path);
  }
  it('allows guests, filters out unavailable tests and skips empty counts', async () => {
    await get().expect(200, {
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
    expect(testVersion.findMany.mock.calls[0][0]).toMatchObject({
      where: visible,
      skip: 0,
      take: 20,
      orderBy: [{ published_at: 'desc' }, { id: 'asc' }],
    });
    expect(testVersion.count).toHaveBeenCalledWith({ where: visible });
    expect(question.groupBy).not.toHaveBeenCalled();
  });
  it('uses the same filters for pagination and counts by version in one batch', async () => {
    testVersion.findMany.mockResolvedValue([row]);
    testVersion.count.mockResolvedValue(11);
    question.groupBy.mockResolvedValue([
      { test_version_id: versionId, _count: { _all: 35 } },
    ]);
    const { body } = await get()
      .query({
        examTypeCode: ' toeic ',
        examTypeId: exam_type.id,
        search: ' TOEIC ',
        page: 2,
        limit: 10,
      })
      .expect(200);
    expect(publicTestPage.parse(body)).toEqual(body);
    expect(body.data[0]).toMatchObject({
      id: testId,
      title: row.title_snapshot,
      total_sections: 2,
      total_questions: 35,
    });
    expect(body.meta).toEqual({
      page: 2,
      limit: 10,
      total: 11,
      totalPages: 2,
      hasNextPage: false,
      hasPreviousPage: true,
    });
    const where = {
      ...visible,
      test: {
        archived_at: null,
        exam_type_id: exam_type.id,
        exam_type: { status: 'active', code: 'TOEIC' },
      },
      title_snapshot: { mode: 'insensitive', contains: 'TOEIC' },
    };
    expect(testVersion.findMany.mock.calls[0][0]).toMatchObject({
      where,
      skip: 10,
      take: 10,
    });
    expect(testVersion.count).toHaveBeenCalledWith({ where });
    expect(question.groupBy).toHaveBeenCalledExactlyOnceWith({
      by: ['test_version_id'],
      where: { test_version_id: { in: [versionId] } },
      _count: { _all: true },
    });
  });
  it('matches literal wildcard characters', async () => {
    await get().query({ search: '50%_A' }).expect(200);
    expect(
      testVersion.findMany.mock.calls[0][0].where.title_snapshot.contains,
    ).toBe('50\\%\\_A');
  });
  it.each([
    { archived: 'true' },
    { status: 'draft' },
    { page: 0 },
    { limit: 101 },
    { examTypeId: 'bad' },
    { examTypeCode: '!' },
  ])('rejects invalid filters %j', async (query) => {
    await get().query(query).expect(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it('returns ordered sections and numeric totals without protected content', async () => {
    const part = {
      code: 'PART_1',
      title: 'Listening',
      skill: 'listening',
      suggested_seconds: null,
    };
    testVersion.findFirst.mockResolvedValue({
      ...row,
      scoring_config: {},
      testSections: [
        { ...part, id: first, position: 1, rubric_config: {} },
        { ...part, id: second, code: 'PART_2', position: 2 },
      ],
    });
    question.groupBy.mockResolvedValue([
      { section_id: second, _count: { _all: 20 } },
      { section_id: first, _count: { _all: 10 } },
    ]);
    const { body } = await get(url + '/' + testId).expect(200);
    expect(publicTestDetail.parse(body)).toEqual(body);
    expect(body.total_questions).toBe(30);
    expect(body.attempts).toBe(7);
    expect(body.sections).toEqual([
      { ...part, id: first, position: 1, total_questions: 10 },
      { ...part, id: second, code: 'PART_2', position: 2, total_questions: 20 },
    ]);
    const args = testVersion.findFirst.mock.calls[0][0];
    expect(args.where).toEqual({ ...visible, test_id: testId });
    expect(args.select.testSections.orderBy).toEqual({ position: 'asc' });
    expect(JSON.stringify(args.select)).not.toMatch(
      /rubric_config|scoring_config|answerKeys|questionGroups|transcript|owner/,
    );
    expect(question.groupBy).toHaveBeenCalledWith({
      by: ['section_id'],
      where: { test_version_id: versionId },
      _count: { _all: true },
    });
  });
  it('returns 400 for invalid IDs and 404 for unavailable tests', async () => {
    await get(url + '/bad').expect(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    testVersion.findFirst.mockResolvedValue(null);
    await get(url + '/' + testId).expect(404);
    expect(question.groupBy).not.toHaveBeenCalled();
  });
  it('documents search and public detail in Swagger', async () => {
    const { body } = await get('/api/docs-json').expect(200);
    const list = body.paths[url].get;
    expect(list.parameters.map((p: { name: string }) => p.name).sort()).toEqual(
      ['examTypeCode', 'examTypeId', 'limit', 'page', 'search'],
    );
    expect(body.paths[url + '/{id}'].get.responses['404']).toBeDefined();
  });
});

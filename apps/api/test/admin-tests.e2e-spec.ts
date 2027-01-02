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
import {
  adminTest,
  adminTestPage,
  adminTestDetail,
} from '../src/tests/dto/test.responses.js';
import { createdTestVersion } from '../src/tests/dto/create-test-version.dto.js';
import {
  testVersionPage,
  testVersionDetail,
} from '../src/tests/dto/test-version.responses.js';
import { createdTestSection } from '../src/tests/dto/create-test-section.dto.js';
import {
  testSectionDetail,
  testSectionList,
} from '../src/tests/dto/test-section.responses.js';
import { createdQuestionGroup } from '../src/tests/dto/create-question-group.dto.js';
import {
  questionGroupList,
  questionGroupDetail,
} from '../src/tests/dto/question-group.responses.js';
import { createdQuestion } from '../src/tests/dto/create-question.dto.js';
import {
  questionList,
  questionDetail,
} from '../src/tests/dto/question.responses.js';
import { answerKeyResponse } from '../src/tests/dto/set-answer-key.dto.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('/api/v1/admin/tests', () => {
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

  const tx = {
    answerKey: { upsert: vi.fn(), deleteMany: vi.fn() },
    examType: { findUnique: vi.fn(), findMany: vi.fn() },
    test: { create: vi.fn(), findUnique: vi.fn(), findMany: vi.fn() },
    testVersion: { create: vi.fn(), update: vi.fn() },
    mediaAsset: { findUnique: vi.fn() },
    question: {
      create: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    questionGroup: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      findMany: vi.fn(),
    },
    testSection: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      findMany: vi.fn(),
    },
  };
  let policy: {grants:Record<string,string[]>}|null=null
  const assignedId=randomUUID()
  let assigned=true
  const prisma = {
    courseAssignment:{findUnique:async({where}: {where:{course_id_teacher_id:{course_id:string}}})=>assigned&&where.course_id_teacher_id.course_id===assignedId?{rights:['course.read']}:null},
    examType: { findFirst: vi.fn() },
    answerKey: { findUnique: vi.fn() },
    question: { findUnique: vi.fn() },
    questionGroup: { findUnique: vi.fn() },
    testSection: { findUnique: vi.fn() },
    testVersion: { findUnique: vi.fn(), update: vi.fn() },
    test: {
      update: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      findUnique: vi.fn(),
    },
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
      .useValue(Object.assign(prisma, securityFixture(), { permissionRevision: { findFirst: async () => policy } }))
      .compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    setupSwagger(app);
    await app.init();
    for (const account of accounts) {
      const { accessToken } = await app.get(TokenService).issue(account.id, {
        method: 'password',
        claims: { sessionKey: randomUUID() },
      });
      tokens.set(account.roles[0].role, accessToken);
    }
  });
  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (work) =>
      Array.isArray(work) ? Promise.all(work) : work(tx),
    );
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

  describe('admin permissions', () => {
    const path = '/api/v1/admin/permissions';
    it('limits teacher media previews to assigned courses and checks revocation on the same token',async()=>{
const auth='Bearer '+tokens.get(Role.TEACHER)
const read=(course:string)=>request(app.getHttpServer()).get('/api/v1/courses/'+course+'/content/not-a-uuid/preview').set('Authorization',auth)
try{
policy={grants:{teacher:['course.read','media.read']}}
await read(assignedId).expect(400)
await read(randomUUID()).expect(403)
await request(app.getHttpServer()).get('/api/v1/admin/media').set('Authorization',auth).expect(403)
assigned=false
await read(assignedId).expect(403)
assigned=true
policy={grants:{teacher:[]}}
await read(assignedId).expect(403)
}finally{policy=null;assigned=true}
})
    it.each([Role.STUDENT, Role.TEACHER])('rejects %s', async (role) => {
      const auth = 'Bearer ' + tokens.get(role);
      await request(app.getHttpServer()).get(path).set('Authorization', auth).expect(403);
      await request(app.getHttpServer()).post(path).set('Authorization', auth).send({}).expect(403);
    });
    it('rejects incomplete permissions', async () => {
      await request(app.getHttpServer()).post(path)
        .set('Authorization', 'Bearer ' + tokens.get(Role.ADMIN))
        .send({on:true}).expect(400);
    });
  });

  it.each([Role.STUDENT, Role.TEACHER])('protects analytics from %s', async role=>{
    for(const suffix of ['', '/excel']) await request(app.getHttpServer()).get('/api/v1/admin/analytics'+suffix).set('Authorization','Bearer '+tokens.get(role)).expect(403)
  })
  it.each([Role.STUDENT,Role.TEACHER])('protects orders from %s',async role=>{
    const auth='Bearer '+tokens.get(role)
    for(const path of ['/api/v1/admin/orders','/api/v1/admin/orders/excel']) await request(app.getHttpServer()).get(path).set('Authorization',auth).expect(403)
    await request(app.getHttpServer()).post('/api/v1/admin/orders').set('Authorization',auth).send({}).expect(403)
  })
  describe('admin enrollments', () => {
    const path = '/api/v1/admin/enrollments';
    it.each([Role.STUDENT, Role.TEACHER])('rejects %s', async (role) => {
      const auth = 'Bearer ' + tokens.get(role);
      await request(app.getHttpServer()).get(path).set('Authorization', auth).expect(403);
      await request(app.getHttpServer()).post(path).set('Authorization', auth).send({}).expect(403);
    });
    it('rejects incomplete enrollments', async () => {
      await request(app.getHttpServer()).post(path)
        .set('Authorization', 'Bearer ' + tokens.get(Role.ADMIN))
        .send({on:true}).expect(400);
    });
  });

  describe('admin assignments', () => {
    const path = '/api/v1/admin/assignments';
    it.each([Role.STUDENT, Role.TEACHER])('rejects %s', async (role) => {
      const auth = 'Bearer ' + tokens.get(role);
      await request(app.getHttpServer()).get(path).set('Authorization', auth).expect(403);
      await request(app.getHttpServer()).post(path).set('Authorization', auth).send({}).expect(403);
    });
    it('rejects incomplete assignments', async () => {
      await request(app.getHttpServer()).post(path)
        .set('Authorization', 'Bearer ' + tokens.get(Role.ADMIN))
        .send({on:true}).expect(400);
    });
  });

  describe('admin settings', () => {
    const path = '/api/v1/admin/settings';
    it.each([Role.STUDENT, Role.TEACHER])('rejects %s', async (role) => {
      const auth = 'Bearer ' + tokens.get(role);
      await request(app.getHttpServer()).get(path).set('Authorization', auth).expect(403);
      await request(app.getHttpServer()).post(path).set('Authorization', auth).send({}).expect(403);
    });
    it('rejects incomplete settings', async () => {
      await request(app.getHttpServer()).post(path)
        .set('Authorization', 'Bearer ' + tokens.get(Role.ADMIN))
        .send({on:true}).expect(400);
    });
  });

  describe('admin reports', () => {
    const path = '/api/v1/admin/reports';
    it.each([Role.STUDENT, Role.TEACHER])('rejects %s', async (role) => {
      const auth = 'Bearer ' + tokens.get(role);
      await request(app.getHttpServer()).get(path).set('Authorization', auth).expect(403);
      await request(app.getHttpServer()).post(path).set('Authorization', auth).send({}).expect(403);
    });
    it('rejects sanction without a reason', async () => {
      await request(app.getHttpServer()).post(path)
        .set('Authorization', 'Bearer ' + tokens.get(Role.ADMIN))
        .send({id: randomUUID(), action: 'ban', note: '  '}).expect(400);
    });
  });

  describe('admin notifications', () => {
    const path = '/api/v1/admin/notifications';
    it.each([Role.STUDENT, Role.TEACHER])('rejects %s', async (role) => {
      const auth = 'Bearer ' + tokens.get(role);
      await request(app.getHttpServer()).get(path).set('Authorization', auth).expect(403);
      await request(app.getHttpServer()).post(path).set('Authorization', auth).send({}).expect(403);
    });
    it('rejects incomplete campaign', async () => {
      await request(app.getHttpServer()).post(path)
        .set('Authorization', 'Bearer ' + tokens.get(Role.ADMIN))
        .send({action: 'send'}).expect(400);
    });
  });

  describe('admin credentials', () => {
    const base = '/api/v1/admin/credentials';
    it.each([Role.STUDENT, Role.TEACHER])('denies %s access', async (role) => {
      const auth = 'Bearer ' + tokens.get(role);
      for (const path of ['', '/eligible', '/lookup/' + 'x'.repeat(32), '/' + randomUUID()]) {
        await request(app.getHttpServer()).get(base + path).set('Authorization', auth).expect(403);
      }
      for (const action of ['issue', 'revoke']) {
        await request(app.getHttpServer()).post(base + '/' + randomUUID() + '/' + action)
          .set('Authorization', auth).send({ reason: 'Kiểm tra quyền' }).expect(403);
      }
    });
    it.each(['?page=0', '?chain=invalid', '/lookup/bad', '?course=bad'])('validates %s', async suffix => {
      await request(app.getHttpServer()).get(base + suffix)
        .set('Authorization', 'Bearer ' + tokens.get(Role.ADMIN)).expect(400);
    });
  });

  describe('admin flashcards', () => {
    const base = '/api/v1/admin/flashcards';
    it.each([Role.STUDENT, Role.TEACHER])('rejects %s', async (role) => {
      for (const path of [base, base + '/export', base + '/template']) {
        await request(app.getHttpServer()).get(path)
          .set('Authorization', 'Bearer ' + tokens.get(role)).expect(403);
      }
      await request(app.getHttpServer()).post(base)
        .set('Authorization', 'Bearer ' + tokens.get(role)).send({}).expect(403);
    });
    it('validates flashcard mutations', async () => {
      await request(app.getHttpServer()).post(base)
        .set('Authorization', 'Bearer ' + tokens.get(Role.ADMIN))
        .send({action:'remove',id:randomUUID()}).expect(400);
    });
    it('downloads Excel template', async () => {
      await request(app.getHttpServer()).get(base + '/template')
        .set('Authorization', 'Bearer ' + tokens.get(Role.ADMIN))
        .expect('Content-Type', /spreadsheetml/).expect(200);
    });
  });

  describe('admin attempts', () => {
    const base = '/api/v1/admin/attempts';
    it.each([Role.STUDENT, Role.TEACHER])('rejects %s for list and detail', async (role) => {
      for (const path of [base, base + '/' + randomUUID()]) {
        await request(app.getHttpServer())
          .get(path)
          .set('Authorization', 'Bearer ' + tokens.get(role))
          .expect(403);
      }
    });
    it.each(['?page=0', '?version=invalid', '?status=bad', '/bad'])('validates %s', async (suffix) => {
      await request(app.getHttpServer())
        .get(base + suffix)
        .set('Authorization', 'Bearer ' + tokens.get(Role.ADMIN))
        .expect(400);
    });
  });
  describe('admin question bank', () => {
    const base = '/api/v1/admin/question-bank';
    const input = {
      title: 'Mock',
      minutes: 30,
      items: [
        { id: 1, revision: 1 },
        { id: 2, revision: 1 },
      ],
    };
    const post = (body: unknown) =>
      request(app.getHttpServer())
        .post(base + '/draft')
        .set('Authorization', 'Bearer ' + tokens.get(Role.ADMIN))
        .send(body as object);
    it('restricts answer access and draft creation to admins', async () => {
      await request(app.getHttpServer()).get(base).expect(401);
      await request(app.getHttpServer())
        .get(base)
        .set('Authorization', 'Bearer ' + tokens.get(Role.STUDENT))
        .expect(403);
      await request(app.getHttpServer())
        .post(base + '/draft')
        .set('Authorization', 'Bearer ' + tokens.get(Role.TEACHER))
        .send(input)
        .expect(403);
    });
    it('rejects repeated questions', async () => {
      await post({ ...input, items: [input.items[0], input.items[0]] }).expect(
        400,
      );
    });
    it('rejects stale selections', async () => {
      prisma.$transaction.mockImplementationOnce((fn) =>
        fn({ bankQuestion: { findMany: async () => [] } }),
      );
      await post(input).expect(409);
    });
    it('cannot mix exam types', async () => {
      prisma.$transaction.mockImplementationOnce((fn) =>
        fn({
          bankQuestion: {
            findMany: async () =>
              input.items.map((r) => ({
                ...r,
                exam_type_id: randomUUID(),
                skill: 'reading',
                content: {
                  text: 'Hello',
                  answers: ['yes', 'no'],
                  correct: 1,
                  kind: 'single',
                  why: '',
                  points: 1,
                  image: null,
                },
              })),
          },
        }),
      );
      await post(input).expect(400);
    });
  });
  describe('bank tools', () => {
    const base = '/api/v1/admin/question-bank/tools/';
    it('requires admin permissions for export and sampling', async () => {
      await request(app.getHttpServer())
        .get(base + 'export')
        .expect(401);
      await request(app.getHttpServer())
        .post(base + 'sample')
        .set('Authorization', 'Bearer ' + tokens.get(Role.STUDENT))
        .send({})
        .expect(403);
    });
    it('rejects incorrect percentages', async () => {
      await request(app.getHttpServer())
        .post(base + 'sample')
        .set('Authorization', 'Bearer ' + tokens.get(Role.ADMIN))
        .send({
          examTypeId: randomUUID(),
          skills: [{ skill: 'reading', count: 1 }],
          count: 1,
          ratios: { easy: 25, medium: 25, hard: 25 },
        })
        .expect(400);
    });
  });
  describe('Excel import', () => {
    const path = url + '/excel';
    it('requires an admin for each Excel operation', async () => {
      await request(app.getHttpServer())
        .get(path + '/template')
        .expect(401);
      for (const action of ['preview', 'import'])
        await request(app.getHttpServer())
          .post(path + '/' + action)
          .set('Authorization', 'Bearer ' + tokens.get(Role.STUDENT))
          .expect(403);
    });
    it('downloads and previews a template without writes and blocks duplicates on commit', async () => {
      prisma.examType.findFirst.mockResolvedValue({ code: 'TOEIC' });
      tx.examType.findMany.mockResolvedValue([
        { id: input.examTypeId, code: 'TOEIC' },
      ]);
      tx.test.findMany.mockResolvedValue([]);
      const auth = 'Bearer ' + tokens.get(Role.ADMIN);
      const { body } = await request(app.getHttpServer())
        .get(path + '/template')
        .set('Authorization', auth)
        .buffer(true)
        .parse((res, cb) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk) => chunks.push(chunk));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        })
        .expect(200);
      const send = (action: string) =>
        request(app.getHttpServer())
          .post(path + '/' + action)
          .set('Authorization', auth)
          .attach('file', body, 'sample.xlsx')
          .expect(201);
      const preview = await send('preview');
      expect(preview.body).toMatchObject({ count: 1, created: [] });
      tx.test.findMany.mockResolvedValue([
        { slug: 'english-practice-01', exam_type: { code: 'TOEIC' } },
      ]);
      const blocked = await send('import');
      expect(blocked.body.rows[0].errors[0]).toContain('đã tồn tại');
      expect(tx.test.create).not.toHaveBeenCalled();
    });
  });
  describe('admin test reads', () => {
    const id = randomUUID();
    const row = {
      id,
      exam_type_id: input.examTypeId,
      owner_id: accounts[0].id,
      title: 'TOEIC Test 01',
      slug: 'toeic-01',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      archived_at: null,
      exam_type: { id: input.examTypeId, code: 'TOEIC', name: 'TOEIC' },
      owner: { id: accounts[0].id, display_name: accounts[0].display_name },
    };
    const detail = url + '/' + id;
    function get(path: string, role: Role | null = Role.ADMIN) {
      const req = request(app.getHttpServer()).get(path);
      if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
      return req;
    }
    beforeEach(() => {
      prisma.test.findMany.mockResolvedValue([]);
      prisma.test.count.mockResolvedValue(0);
    });
    it('opens an empty structure for a new exam', async () => {
      tx.test.findUnique.mockResolvedValue({
        title: row.title,
        archived_at: null,
        testVersions: [],
      });
      const { body } = await get(detail + '/structure').expect(200);
      expect(body).toMatchObject({
        title: row.title,
        parts: [],
        versionId: null,
        versions: [],
      });
    });
    it('rejects invalid correct indexes before writing the structure', async () => {
      await request(app.getHttpServer())
        .patch(detail + '/structure')
        .set('Authorization', 'Bearer ' + tokens.get(Role.ADMIN))
        .send({
          versionId: null,
          revision: null,
          seconds: 120,
          parts: [
            {
              name: 'Part 1',
              skill: 'reading',
              groups: [
                {
                  name: 'Example',
                  audio: null,
                  qs: [
                    {
                      text: 'Question',
                      image: null,
                      answers: ['A', 'B'],
                      correct: 2,
                      why: '',
                      points: 1,
                    },
                  ],
                },
              ],
            },
          ],
        })
        .expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it.each([url, detail, detail + '/structure'])(
      'protects %s',
      async (path) => {
        await get(path, null).expect(401);
        await get(path, Role.STUDENT).expect(403);
        await get(path, Role.TEACHER).expect(403);
        expect(prisma.test.findMany).not.toHaveBeenCalled();
        expect(prisma.test.findUnique).not.toHaveBeenCalled();
      },
    );
    it('lists all archive states by default with stable ordering', async () => {
      const { body } = await get(url).expect(200);
      expect(body).toEqual({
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
      expect(prisma.test.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {},
          skip: 0,
          take: 20,
          orderBy: [{ created_at: 'desc' }, { id: 'asc' }],
        }),
      );
    });
    it('filters both rows and total by title, exam type and non-archived status', async () => {
      prisma.test.findMany.mockResolvedValue([
        {
          ...row,
          testVersions: [
            {
              version_no: 2,
              testSections: [
                {
                  questionGroups: [
                    { _count: { questions: 4 } },
                    { _count: { questions: 1 } },
                  ],
                },
                { questionGroups: [{ _count: { questions: 2 } }] },
              ],
            },
          ],
        },
      ]);
      prisma.test.count.mockResolvedValue(11);
      const { body } = await get(url)
        .query({
          page: 2,
          limit: 10,
          search: ' TOEIC ',
          examTypeId: input.examTypeId,
          archived: 'false',
        })
        .expect(200);
      expect(adminTestPage.parse(body)).toEqual(body);
      expect(body).toEqual({
        data: [{ ...row, version_no: 2, section_count: 2, question_count: 7 }],
        meta: {
          page: 2,
          limit: 10,
          total: 11,
          totalPages: 2,
          hasPreviousPage: true,
          hasNextPage: false,
        },
      });
      const where = {
        title: { contains: 'TOEIC', mode: 'insensitive' },
        exam_type_id: input.examTypeId,
        archived_at: null,
      };
      expect(prisma.test.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where, skip: 10, take: 10 }),
      );
      expect(prisma.test.count).toHaveBeenCalledWith({ where });
    });
    it('filters archived tests and treats wildcard characters as literal text', async () => {
      await get(url).query({ archived: 'true', search: '50%_A' }).expect(200);
      expect(prisma.test.count).toHaveBeenCalledWith({
        where: {
          archived_at: { not: null },
          title: { contains: '50\\%\\_A', mode: 'insensitive' },
        },
      });
    });
    it.each([
      { page: 0 },
      { limit: 101 },
      { limit: 1.5 },
      { archived: 'yes' },
      { examTypeId: 'bad' },
      { unknown: 'x' },
    ])('rejects invalid query %j', async (query) => {
      await get(url).query(query).expect(400);
      expect(prisma.test.findMany).not.toHaveBeenCalled();
    });
    it('reads archived details including version count and limited owner fields', async () => {
      const saved = {
        ...row,
        archived_at: new Date().toISOString(),
        _count: { testVersions: 3 },
      };
      prisma.test.findUnique.mockResolvedValue(saved);
      const { body } = await get(detail).expect(200, saved);
      expect(adminTestDetail.parse(body)).toEqual(body);
      const args = prisma.test.findUnique.mock.calls[0][0];
      expect(args.where).toEqual({ id });
      expect(args.select.owner.select).toEqual({
        id: true,
        display_name: true,
      });
      expect(args.select._count.select).toEqual({ testVersions: true });
    });
    it('distinguishes invalid UUIDs and missing tests', async () => {
      await get(url + '/bad').expect(400);
      expect(prisma.test.findUnique).not.toHaveBeenCalled();
      prisma.test.findUnique.mockResolvedValue(null);
      await get(detail).expect(404);
    });
    it('documents filters and detail in Swagger', async () => {
      const { body } = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      const list = body.paths[url].get;
      expect(
        list.parameters.map((p: { name: string }) => p.name).sort(),
      ).toEqual(['archived', 'examTypeId', 'limit', 'page', 'search']);
      const one = body.paths[url + '/{id}'].get;
      expect(one.responses['404']).toBeDefined();
      for (const op of [list, one])
        expect(op.security).toEqual([{ bearer: [] }]);
    });
  });

  describe('PATCH admin tests', () => {
    const id = randomUUID();
    const path = url + '/' + id;
    const editBody = { title: ' New title ' };
    function patch(suffix: string, role: Role | null = Role.ADMIN) {
      const req = request(app.getHttpServer()).patch(path + suffix);
      if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
      return suffix ? req : req.send(editBody);
    }
    function dbError(code: string) {
      return new Prisma.PrismaClientKnownRequestError('mock', {
        code,
        clientVersion: Prisma.prismaVersion.client,
      });
    }
    beforeEach(() => {
      prisma.test.update.mockImplementation(async ({ data }) => ({
        id,
        owner_id: accounts[0].id,
        exam_type_id: input.examTypeId,
        title: 'Old title',
        slug: 'old-slug',
        archived_at: null,
        created_at: new Date(),
        ...data,
      }));
    });
    function edit(body: object) {
      return request(app.getHttpServer())
        .patch(path)
        .set('Authorization', 'Bearer ' + tokens.get(Role.ADMIN))
        .send(body);
    }
    it.each(['', '/archive', '/restore'])(
      'protects PATCH :id%s',
      async (suffix) => {
        await patch(suffix, null).expect(401);
        await patch(suffix, Role.STUDENT).expect(403);
        await patch(suffix, Role.TEACHER).expect(403);
        await request(app.getHttpServer())
          .patch(url + '/bad' + suffix)
          .set('Authorization', 'Bearer ' + tokens.get(Role.ADMIN))
          .send(editBody)
          .expect(400);
        expect(prisma.test.update).not.toHaveBeenCalled();
      },
    );
    it('edits only the supplied fields on an unarchived test', async () => {
      const { body } = await patch('').expect(200);
      expect(adminTest.parse(body)).toEqual(body);
      expect(body).toMatchObject({ title: 'New title', slug: 'old-slug' });
      expect(prisma.test.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id, archived_at: null },
          data: { title: 'New title', updated_at: expect.any(Date) },
        }),
      );
      const slugEdit = await edit({ slug: ' NEW-SLUG ' }).expect(200);
      expect(slugEdit.body.slug).toBe('new-slug');
    });
    it.each([
      {},
      { title: '  ' },
      { slug: 'bad slug' },
      { examTypeId: randomUUID() },
      { owner_id: randomUUID() },
      { archived_at: null },
    ])('rejects invalid edits %j', async (data) => {
      await edit(data).expect(400);
      expect(prisma.test.update).not.toHaveBeenCalled();
    });
    it('returns conflict for an existing slug', async () => {
      prisma.test.update.mockRejectedValue(dbError('P2002'));
      await edit({ slug: 'taken' }).expect(409);
    });
    it('archives only when no published course uses the test', async () => {
      const { body } = await patch('/archive').expect(200);
      expect(body.archived_at).toEqual(expect.any(String));
      expect(body.archived_at).toBe(body.updated_at);
      const args = prisma.test.update.mock.calls[0][0];
      expect(args.where).toEqual({
        id,
        archived_at: null,
        final_courses: { none: { status: 'published' } },
        practice_lessons: { none: { course: { status: 'published' } } },
      });
      expect(args.data).toEqual({
        archived_at: expect.any(Date),
        updated_at: expect.any(Date),
      });
    });
    it('restores an archived test without modifying its content', async () => {
      const { body } = await patch('/restore').expect(200);
      expect(body.archived_at).toBeNull();
      expect(prisma.test.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id, archived_at: { not: null } },
          data: { archived_at: null, updated_at: expect.any(Date) },
        }),
      );
    });
    it.each(['', '/archive', '/restore'])(
      'distinguishes missing tests from conflicting state on :id%s',
      async (suffix) => {
        prisma.test.update.mockRejectedValue(dbError('P2025'));
        // Both audit snapshots and the business check see the same record per request.
        prisma.test.findUnique.mockResolvedValue(null);
        await patch(suffix).expect(404);
        prisma.test.findUnique.mockResolvedValue({ id });
        await patch(suffix).expect(409);
        expect(prisma.test.findUnique).toHaveBeenCalledWith({
          where: { id },
          select: { id: true },
        });
      },
    );
    it('documents all three PATCH operations and only editable fields', async () => {
      const { body } = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      for (const suffix of ['', '/archive', '/restore']) {
        const op = body.paths[url + '/{id}' + suffix].patch;
        expect(op.security).toEqual([{ bearer: [] }]);
        expect(Object.keys(op.responses)).toEqual([
          '200',
          '400',
          '401',
          '403',
          '404',
          '409',
        ]);
        if (!suffix)
          expect(
            Object.keys(
              op.requestBody.content['application/json'].schema.properties,
            ).sort(),
          ).toEqual(['slug', 'title']);
      }
    });
  });

  describe('POST :testId/versions', () => {
    const id = randomUUID();
    const path = url + '/' + id + '/versions';
    const dto = { durationSeconds: 7200 };
    const test = { title: 'TOEIC 01', archived_at: null, testVersions: [] };
    function create(
      body: object = dto,
      role: Role | null = Role.ADMIN,
      endpoint = path,
    ) {
      const req = request(app.getHttpServer()).post(endpoint);
      if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
      return req.send(body);
    }
    function conflict(code: string) {
      return new Prisma.PrismaClientKnownRequestError('mock', {
        code,
        clientVersion: Prisma.prismaVersion.client,
      });
    }
    beforeEach(() => {
      tx.test.findUnique.mockResolvedValue(test);
      tx.testVersion.create.mockImplementation(async ({ data }) => ({
        ...data,
        id: randomUUID(),
        created_at: new Date(),
        updated_at: new Date(),
      }));
    });
    it('uses the current title and starts at version one without publishing', async () => {
      const { body } = await create().expect(201);
      expect(createdTestVersion.parse(body)).toEqual(body);
      expect(body).toMatchObject({
        test_id: id,
        version_no: 1,
        status: 'draft',
        title_snapshot: test.title,
        duration_seconds: 7200,
        scoring_config: {},
        published_at: null,
      });
      expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
        isolationLevel: 'Serializable',
      });
      expect(tx.test.findUnique).toHaveBeenCalledWith({
        where: { id },
        select: {
          title: true,
          archived_at: true,
          testVersions: {
            orderBy: { version_no: 'desc' },
            take: 1,
            select: { version_no: true },
          },
        },
      });
    });
    it('uses the highest version for this test regardless of status', async () => {
      tx.test.findUnique.mockResolvedValue({
        ...test,
        testVersions: [{ version_no: 7 }],
      });
      expect((await create().expect(201)).body.version_no).toBe(8);
    });
    it.each([
      [null, 401],
      [Role.STUDENT, 403],
      [Role.TEACHER, 403],
    ] as const)('blocks %s', async (role, status) => {
      await create(dto, role).expect(status);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it.each([
      {},
      { durationSeconds: 0 },
      { durationSeconds: 1.5 },
      { durationSeconds: 2147483648 },
      { durationSeconds: '7200' },
      { ...dto, status: 'published' },
      { ...dto, versionNo: 5 },
      { ...dto, titleSnapshot: 'Other' },
    ])('rejects invalid input %j', async (body) => {
      await create(body).expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it('distinguishes invalid, missing and archived tests', async () => {
      await create(dto, Role.ADMIN, url + '/bad/versions').expect(400);
      tx.test.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ ...test, archived_at: new Date() });
      await create().expect(404);
      await create().expect(409);
      expect(tx.testVersion.create).not.toHaveBeenCalled();
    });
    it('rejects integer overflow without inserting a version', async () => {
      tx.test.findUnique.mockResolvedValue({
        ...test,
        testVersions: [{ version_no: 2147483647 }],
      });
      await create().expect(409);
      expect(tx.testVersion.create).not.toHaveBeenCalled();
    });
    it.each(['P2002', 'P2034'])(
      're-reads the latest version after %s',
      async (code) => {
        tx.test.findUnique.mockResolvedValueOnce(test).mockResolvedValueOnce({
          ...test,
          testVersions: [{ version_no: 1 }],
        });
        tx.testVersion.create.mockRejectedValueOnce(conflict(code));
        expect((await create().expect(201)).body.version_no).toBe(2);
        expect(prisma.$transaction).toHaveBeenCalledTimes(2);
      },
    );
    it('returns conflict after three unsuccessful attempts', async () => {
      tx.testVersion.create.mockRejectedValue(conflict('P2034'));
      await create().expect(409);
      expect(prisma.$transaction).toHaveBeenCalledTimes(3);
    });
    it('documents the draft request and admin responses', async () => {
      const { body } = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      const op = body.paths[url + '/{testId}/versions'].post;
      expect(op.security).toEqual([{ bearer: [] }]);
      expect(
        op.requestBody.content['application/json'].schema.required,
      ).toEqual(['durationSeconds']);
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

  describe('GET test versions', () => {
    const testId = randomUUID(),
      versionId = randomUUID();
    const list = url + '/' + testId + '/versions';
    const detail = list + '/' + versionId;
    const timestamp = new Date().toISOString();
    const version = {
      id: versionId,
      test_id: testId,
      version_no: 4,
      status: 'published',
      title_snapshot: 'IELTS 01',
      duration_seconds: 3600,
      published_at: timestamp,
      created_at: timestamp,
      updated_at: timestamp,
      _count: { testSections: 4 },
    };
    function read(path: string, role: Role | null = Role.ADMIN) {
      const req = request(app.getHttpServer()).get(path);
      if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
      return req;
    }
    it.each([list, detail])('requires admin on %s', async (path) => {
      await read(path, null).expect(401);
      await read(path, Role.STUDENT).expect(403);
      await read(path, Role.TEACHER).expect(403);
      expect(tx.test.findUnique).not.toHaveBeenCalled();
      expect(prisma.testVersion.findUnique).not.toHaveBeenCalled();
    });
    it('distinguishes a missing test from a test with no versions', async () => {
      tx.test.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({
        testVersions: [],
        _count: { testVersions: 0 },
      });
      await read(list).expect(404);
      await read(list).expect(200, {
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
      const args = tx.test.findUnique.mock.calls[1][0];
      expect(args.where).toEqual({ id: testId });
      expect(args.select.testVersions).toMatchObject({
        where: {},
        skip: 0,
        take: 20,
        orderBy: { version_no: 'desc' },
      });
    });
    it.each(['draft', 'published', 'archived'])(
      'counts and paginates only %s versions',
      async (status) => {
        const item = {
          ...version,
          status,
          published_at: status === 'draft' ? null : timestamp,
        };
        tx.test.findUnique.mockResolvedValue({
          testVersions: [item],
          _count: { testVersions: 11 },
        });
        const { body } = await read(list)
          .query({ page: 2, limit: 10, status })
          .expect(200);
        expect(testVersionPage.parse(body)).toEqual(body);
        expect(body).toEqual({
          data: [item],
          meta: {
            page: 2,
            limit: 10,
            total: 11,
            totalPages: 2,
            hasNextPage: false,
            hasPreviousPage: true,
          },
        });
        const { select } = tx.test.findUnique.mock.calls[0][0];
        expect(select.testVersions).toMatchObject({
          where: { status },
          skip: 10,
          take: 10,
          orderBy: { version_no: 'desc' },
          select: { _count: { select: { testSections: true } } },
        });
        expect(select.testVersions.select).not.toHaveProperty('scoring_config');
        expect(select._count.select.testVersions.where).toEqual({ status });
      },
    );
    it.each([
      { page: 0 },
      { limit: 101 },
      { status: 'active' },
      { unknown: 'x' },
    ])('rejects invalid query %j', async (query) => {
      await read(list).query(query).expect(400);
      expect(tx.test.findUnique).not.toHaveBeenCalled();
    });
    it('rejects invalid route UUIDs', async () => {
      await read(list.replace(testId, 'bad')).expect(400);
      await read(detail.replace(testId, 'bad')).expect(400);
      await read(list + '/bad').expect(400);
      expect(tx.test.findUnique).not.toHaveBeenCalled();
      expect(prisma.testVersion.findUnique).not.toHaveBeenCalled();
    });
    it('includes scoring configuration only for the matching test and version', async () => {
      const saved = { ...version, scoring_config: { bands: [1, 2] } };
      prisma.testVersion.findUnique.mockImplementation(async ({ where }) =>
        where.id === versionId && where.test_id === testId ? saved : null,
      );
      const { body } = await read(detail).expect(200, saved);
      expect(testVersionDetail.parse(body)).toEqual(saved);
      expect(
        prisma.testVersion.findUnique.mock.calls[0][0].select,
      ).toMatchObject({
        scoring_config: true,
        _count: { select: { testSections: true } },
      });
      await read(detail.replace(testId, randomUUID())).expect(404);
      await read(detail.replace(versionId, randomUUID())).expect(404);
    });
    it('documents filters, path IDs and bearer auth in Swagger', async () => {
      const { body } = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      const base = url + '/{testId}/versions';
      const all = body.paths[base].get;
      const one = body.paths[base + '/{versionId}'].get;
      const names = (params: { name: string }[]) =>
        params.map((p) => p.name).sort();
      expect(names(all.parameters)).toEqual([
        'limit',
        'page',
        'status',
        'testId',
      ]);
      expect(names(one.parameters)).toEqual(['testId', 'versionId']);
      for (const op of [all, one]) {
        expect(op.security).toEqual([{ bearer: [] }]);
        expect(Object.keys(op.responses)).toEqual([
          '200',
          '400',
          '401',
          '403',
          '404',
        ]);
      }
    });
  });

  describe('PATCH :testId/versions/:versionId', () => {
    const testId = randomUUID(),
      versionId = randomUUID();
    const path = url + '/' + testId + '/versions/' + versionId;
    const change = { titleSnapshot: '  TOEIC 02  ' };
    const draft = {
      id: versionId,
      test_id: testId,
      version_no: 2,
      status: 'draft',
      title_snapshot: 'TOEIC 01',
      duration_seconds: 3600,
      scoring_config: { bands: [1, 2] },
      published_at: null,
      created_at: new Date(),
      updated_at: new Date(),
      _count: { testSections: 7 },
    };
    function patch(
      body: object,
      role: Role | null = Role.ADMIN,
      endpoint = path,
    ) {
      const req = request(app.getHttpServer()).patch(endpoint);
      if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
      return req.send(body);
    }
    function mockVersion(status: string, archivedAt: Date | null = null) {
      const db = prisma.testVersion;
      db.update.mockImplementation(async ({ where, data }) => {
        if (
          where.id !== versionId ||
          where.test_id !== testId ||
          where.status !== status ||
          where.test.archived_at !== archivedAt
        ) {
          throw new Prisma.PrismaClientKnownRequestError('mock', {
            code: 'P2025',
            clientVersion: Prisma.prismaVersion.client,
          });
        }
        return { ...draft, ...data };
      });
      db.findUnique.mockImplementation(async ({ where }) =>
        where.id === versionId && where.test_id === testId
          ? { id: versionId }
          : null,
      );
    }
    beforeEach(() => mockVersion('draft'));
    it('trims the snapshot title and preserves time, scoring and section count', async () => {
      const { body } = await patch(change).expect(200);
      expect(testVersionDetail.parse(body)).toEqual(body);
      expect(body).toMatchObject({
        title_snapshot: 'TOEIC 02',
        duration_seconds: 3600,
        status: 'draft',
        scoring_config: draft.scoring_config,
        _count: draft._count,
      });
      const args = prisma.testVersion.update.mock.calls[0][0];
      expect(args.where).toEqual({
        id: versionId,
        test_id: testId,
        status: 'draft',
        test: { archived_at: null },
      });
      expect(args.data).toEqual({
        title_snapshot: 'TOEIC 02',
        updated_at: expect.any(Date),
      });
      expect(prisma.test.update).not.toHaveBeenCalled();
    });
    it('updates duration independently or together with the title', async () => {
      const timed = await patch({ durationSeconds: 5400 }).expect(200);
      expect(timed.body).toMatchObject({
        title_snapshot: draft.title_snapshot,
        duration_seconds: 5400,
      });
      const both = await patch({ ...change, durationSeconds: 7200 }).expect(
        200,
      );
      expect(both.body).toMatchObject({
        title_snapshot: 'TOEIC 02',
        duration_seconds: 7200,
      });
    });
    it.each([
      [null, 401],
      [Role.STUDENT, 403],
      [Role.TEACHER, 403],
    ] as const)('rejects role %s', async (role, code) => {
      await patch(change, role).expect(code);
      expect(prisma.testVersion.update).not.toHaveBeenCalled();
    });
    it.each([
      {},
      { titleSnapshot: ' ' },
      { titleSnapshot: 'x'.repeat(201) },
      { durationSeconds: 0 },
      { durationSeconds: 1.5 },
      { durationSeconds: 2147483648 },
      { durationSeconds: '7200' },
      { ...change, status: 'published' },
      { ...change, versionNo: 1 },
      { ...change, scoringConfig: {} },
    ])('rejects invalid data %j', async (body) => {
      await patch(body).expect(400);
      expect(prisma.testVersion.update).not.toHaveBeenCalled();
    });
    it.each(['published', 'archived'])('blocks %s versions', async (status) => {
      mockVersion(status);
      await patch(change).expect(409);
    });
    it('blocks a draft of an archived test', async () => {
      mockVersion('draft', new Date());
      await patch(change).expect(409);
    });
    it.each([testId, versionId])(
      'rejects invalid or mismatched ID %s',
      async (id) => {
        await patch(change, Role.ADMIN, path.replace(id, 'bad')).expect(400);
        expect(prisma.testVersion.update).not.toHaveBeenCalled();
        await patch(change, Role.ADMIN, path.replace(id, randomUUID())).expect(
          404,
        );
      },
    );
    it('documents the editable fields and response codes', async () => {
      const { body } = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      const op = body.paths[url + '/{testId}/versions/{versionId}'].patch;
      expect(op.security).toEqual([{ bearer: [] }]);
      expect(
        Object.keys(
          op.requestBody.content['application/json'].schema.properties,
        ).sort(),
      ).toEqual(['durationSeconds', 'scoringConfig', 'titleSnapshot']);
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

  describe('POST test sections', () => {
    const testId = randomUUID(),
      versionId = randomUUID();
    const path = url + '/' + testId + '/versions/' + versionId + '/sections';
    const input = {
      code: ' part_1 ',
      title: ' Photographs ',
      skill: 'listening',
      position: 1,
      gradingMode: 'auto',
    };
    function send(
      body: object = input,
      role: Role | null = Role.ADMIN,
      endpoint = path,
    ) {
      const req = request(app.getHttpServer()).post(endpoint);
      if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
      return req.send(body);
    }
    function dbError(code: string) {
      return new Prisma.PrismaClientKnownRequestError('mock', {
        code,
        clientVersion: Prisma.prismaVersion.client,
      });
    }
    beforeEach(() => {
      tx.testVersion.update.mockResolvedValue({ id: versionId });
      tx.testSection.create.mockImplementation(async ({ data }) => ({
        ...data,
        id: randomUUID(),
        rubric_config: null,
      }));
    });
    it('creates a section and updates the matching editable draft in one transaction', async () => {
      const { body } = await send({ ...input, suggestedSeconds: 300 }).expect(
        201,
      );
      expect(createdTestSection.parse(body)).toEqual(body);
      expect(body).toMatchObject({
        test_version_id: versionId,
        code: 'PART_1',
        title: 'Photographs',
        position: 1,
        skill: 'listening',
        grading_mode: 'auto',
        suggested_seconds: 300,
        rubric_config: null,
      });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(tx.testVersion.update).toHaveBeenCalledWith({
        where: {
          id: versionId,
          test_id: testId,
          status: 'draft',
          test: { archived_at: null },
        },
        data: { updated_at: expect.any(Date) },
        select: { id: true },
      });
      expect(tx.testVersion.update).toHaveBeenCalledBefore(
        tx.testSection.create,
      );
    });
    it('accepts a manually graded section with no suggested time', async () => {
      const { body } = await send({
        ...input,
        code: 'TASK-1',
        skill: 'writing',
        title: 'Essay',
        gradingMode: 'manual',
      }).expect(201);
      expect(body).toMatchObject({
        skill: 'writing',
        grading_mode: 'manual',
        suggested_seconds: null,
      });
    });
    it.each([
      [null, 401],
      [Role.TEACHER, 403],
      [Role.STUDENT, 403],
    ] as const)('rejects role %s', async (role, status) => {
      await send(input, role).expect(status);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it.each([
      { code: 'part 1' },
      { title: ' ' },
      { skill: 'bad' },
      { position: 0 },
      { position: 1.5 },
      { suggestedSeconds: -1 },
      { suggestedSeconds: 2147483648 },
      { gradingMode: 'bad' },
      { testVersionId: randomUUID() },
    ])('rejects invalid data %j', async (fields) => {
      await send({ ...input, ...fields }).expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it.each([testId, versionId])(
      'rejects invalid or mismatched UUID %s',
      async (id) => {
        await send(input, Role.ADMIN, path.replace(id, 'bad')).expect(400);
        expect(prisma.$transaction).not.toHaveBeenCalled();
        const other = randomUUID();
        tx.testVersion.update.mockRejectedValue(dbError('P2025'));
        prisma.testVersion.findUnique.mockResolvedValue(null);
        await send(input, Role.ADMIN, path.replace(id, other)).expect(404);
        expect(prisma.testVersion.findUnique).toHaveBeenCalledWith({
          where: {
            id: id === versionId ? other : versionId,
            test_id: id === testId ? other : testId,
          },
          select: { id: true },
        });
        expect(tx.testSection.create).not.toHaveBeenCalled();
      },
    );
    it('prevents insertion when the version exists but is not editable', async () => {
      tx.testVersion.update.mockRejectedValue(dbError('P2025'));
      prisma.testVersion.findUnique.mockResolvedValue({ id: versionId });
      await send().expect(409);
      expect(tx.testSection.create).not.toHaveBeenCalled();
    });
    it.each(['P2002', 'P2034', 'P2003'])(
      'reports a conflict for %s',
      async (code) => {
        tx.testSection.create.mockRejectedValue(dbError(code));
        await send().expect(409);
      },
    );
    it('documents both path parameters, fields and admin responses', async () => {
      const { body } = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      const op =
        body.paths[url + '/{testId}/versions/{versionId}/sections'].post;
      expect(op.security).toEqual([{ bearer: [] }]);
      expect(op.parameters.map((p: { name: string }) => p.name).sort()).toEqual(
        ['testId', 'versionId'],
      );
      expect(
        op.requestBody.content['application/json'].schema.required.sort(),
      ).toEqual(['code', 'gradingMode', 'position', 'skill', 'title']);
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

  describe('GET test sections', () => {
    const testId = randomUUID(),
      versionId = randomUUID(),
      sectionId = randomUUID();
    const list = url + '/' + testId + '/versions/' + versionId + '/sections';
    const detail = list + '/' + sectionId;
    const section = {
      id: sectionId,
      test_version_id: versionId,
      code: 'PART_1',
      title: 'Photographs',
      position: 1,
      skill: 'listening',
      grading_mode: 'auto',
      suggested_seconds: 300,
      _count: { questionGroups: 6 },
    };
    function get(path: string, role: Role | null = Role.ADMIN) {
      const req = request(app.getHttpServer()).get(path);
      if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
      return req;
    }
    it.each([list, detail])('requires admin for %s', async (path) => {
      await get(path, null).expect(401);
      await get(path, Role.STUDENT).expect(403);
      await get(path, Role.TEACHER).expect(403);
      expect(prisma.testSection.findUnique).not.toHaveBeenCalled();
      expect(prisma.testVersion.findUnique).not.toHaveBeenCalled();
    });
    it('orders sections and counts question groups without loading rubrics or questions', async () => {
      const rows = [
        section,
        {
          ...section,
          id: randomUUID(),
          code: 'PART_2',
          position: 2,
          _count: { questionGroups: 0 },
        },
      ];
      prisma.testVersion.findUnique.mockResolvedValue({ testSections: rows });
      const { body } = await get(list).expect(200, rows);
      expect(testSectionList.parse(body)).toEqual(rows);
      const args = prisma.testVersion.findUnique.mock.calls[0][0];
      expect(args.where).toEqual({ id: versionId, test_id: testId });
      expect(args.select.testSections.orderBy).toEqual({ position: 'asc' });
      const fields = args.select.testSections.select;
      expect(fields._count.select).toEqual({ questionGroups: true });
      expect(Object.keys(fields).sort()).toEqual(Object.keys(section).sort());
    });
    it('distinguishes an empty version from a missing or unrelated one', async () => {
      prisma.testVersion.findUnique.mockImplementation(async ({ where }) =>
        where.id === versionId && where.test_id === testId
          ? { testSections: [] }
          : null,
      );
      await get(list).expect(200, []);
      await get(list.replace(testId, randomUUID())).expect(404);
      await get(list.replace(versionId, randomUUID())).expect(404);
    });
    it('returns the rubric and count only for a section within the requested test and version', async () => {
      const saved = {
        ...section,
        grading_mode: 'manual',
        rubric_config: { criteria: ['accuracy'] },
      };
      prisma.testSection.findUnique.mockImplementation(async ({ where }) =>
        where.id === sectionId &&
        where.test_version_id === versionId &&
        where.testVersion.test_id === testId
          ? saved
          : null,
      );
      const { body } = await get(detail).expect(200, saved);
      expect(testSectionDetail.parse(body)).toEqual(saved);
      const args = prisma.testSection.findUnique.mock.calls[0][0];
      expect(args.select).toMatchObject({
        _count: { select: { questionGroups: true } },
        rubric_config: true,
      });
      for (const id of [testId, versionId, sectionId])
        await get(detail.replace(id, randomUUID())).expect(404);
    });
    it.each([list, detail])('rejects malformed UUIDs on %s', async (path) => {
      for (const id of [testId, versionId, sectionId].filter((value) =>
        path.includes(value),
      ))
        await get(path.replace(id, 'invalid')).expect(400);
      expect(prisma.testVersion.findUnique).not.toHaveBeenCalled();
      expect(prisma.testSection.findUnique).not.toHaveBeenCalled();
    });
    it('documents both routes, IDs and group counts in Swagger', async () => {
      const { body } = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      const base = url + '/{testId}/versions/{versionId}/sections';
      for (const suffix of ['', '/{sectionId}']) {
        const op = body.paths[base + suffix].get;
        expect(op.security).toEqual([{ bearer: [] }]);
        expect(Object.keys(op.responses)).toEqual([
          '200',
          '400',
          '401',
          '403',
          '404',
        ]);
        expect(
          op.parameters.map((p: { name: string }) => p.name).sort(),
        ).toEqual(
          suffix
            ? ['sectionId', 'testId', 'versionId']
            : ['testId', 'versionId'],
        );
        const schema = op.responses['200'].content['application/json'].schema;
        const fields = (suffix ? schema : schema.items).properties;
        expect(fields._count.properties.questionGroups).toBeDefined();
        expect('rubric_config' in fields).toBe(Boolean(suffix));
      }
    });
  });

  describe('PATCH test sections', () => {
    const testId = randomUUID(),
      versionId = randomUUID(),
      first = randomUUID(),
      second = randomUUID(),
      third = randomUUID();
    const base = url + '/' + testId + '/versions/' + versionId + '/sections/';
    const edit = base + first,
      reorder = base + 'reorder';
    const change = {
      code: ' part_a ',
      title: ' Listening ',
      suggestedSeconds: null,
    };
    const order = { sectionIds: [second, first, third] };
    const rows = [first, second, third].map((id, index) => ({
      id,
      position: index + 1,
    }));
    const sections = tx.testSection;
    function patch(path: string, body: object, role: Role | null = Role.ADMIN) {
      const req = request(app.getHttpServer()).patch(path);
      if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
      return req.send(body);
    }
    function failure(code: string) {
      return new Prisma.PrismaClientKnownRequestError('mock', {
        code,
        clientVersion: Prisma.prismaVersion.client,
      });
    }
    beforeEach(() => {
      tx.testVersion.update.mockResolvedValue({ id: versionId });
      sections.findMany.mockResolvedValue(rows);
      sections.update.mockResolvedValue({ id: first });
    });
    it.each([
      { path: edit, body: change },
      { path: reorder, body: order },
    ])('protects $path and validates IDs', async ({ path, body }) => {
      await patch(path, body, null).expect(401);
      await patch(path, body, Role.STUDENT).expect(403);
      await patch(path, body, Role.TEACHER).expect(403);
      for (const id of [testId, versionId, first].filter((id) =>
        path.includes(id),
      ))
        await patch(path.replace(id, 'bad'), body).expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it.each([
      { path: edit, body: change },
      { path: reorder, body: order },
    ])('requires the right editable draft on $path', async ({ path, body }) => {
      tx.testVersion.update.mockRejectedValue(failure('P2025'));
      prisma.testVersion.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: versionId });
      await patch(path, body).expect(404);
      await patch(path, body).expect(409);
      expect(tx.testVersion.update.mock.calls[0][0].where).toEqual({
        id: versionId,
        test_id: testId,
        status: 'draft',
        test: { archived_at: null },
      });
      expect(sections.update).not.toHaveBeenCalled();
      expect(sections.updateMany).not.toHaveBeenCalled();
    });
    it('updates normalized fields only and clears suggested time', async () => {
      await patch(edit, change).expect(200);
      const { where, data } = sections.update.mock.calls[0][0];
      expect(where).toEqual({ id: first, test_version_id: versionId });
      expect(data).toEqual({
        code: 'PART_A',
        title: 'Listening',
        suggested_seconds: null,
      });
      expect(data).not.toHaveProperty('position');
      await patch(edit, {
        skill: 'writing',
        gradingMode: 'manual',
        suggestedSeconds: 900,
      }).expect(200);
      expect(sections.update.mock.calls[1][0].data).toMatchObject({
        skill: 'writing',
        grading_mode: 'manual',
        suggested_seconds: 900,
      });
    });
    it.each([
      {},
      { position: 2 },
      { code: 'A B' },
      { suggestedSeconds: 0 },
      { gradingMode: 'x' },
      { title: ' ' },
    ])('rejects invalid edit %j', async (body) => {
      await patch(edit, body).expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it('distinguishes a foreign section from a duplicate code', async () => {
      sections.update
        .mockRejectedValueOnce(failure('P2025'))
        .mockRejectedValueOnce(failure('P2002'));
      await patch(edit, change).expect(404);
      await patch(edit, change).expect(409);
    });
    it.each([
      { sectionIds: [] },
      { sectionIds: ['bad'] },
      { sectionIds: [first, first.toUpperCase(), third] },
    ])('rejects malformed order %j', async (body) => {
      await patch(reorder, body).expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it.each([
      { sectionIds: [first, second] },
      { sectionIds: [first, second, randomUUID()] },
    ])('rejects missing or foreign sections %j', async (body) => {
      await patch(reorder, body).expect(400);
      expect(sections.updateMany).not.toHaveBeenCalled();
      expect(sections.update).not.toHaveBeenCalled();
    });
    it('swaps occupied positions atomically and leaves the third section untouched', async () => {
      const swapped = order.sectionIds.map((id, i) => ({
        id,
        position: i + 1,
      }));
      sections.findMany
        .mockResolvedValueOnce(rows)
        .mockResolvedValueOnce(swapped);
      await patch(reorder, order).expect(200, swapped);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(sections.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { test_version_id: versionId },
          orderBy: { position: 'asc' },
        }),
      );
      expect(sections.updateMany).toHaveBeenCalledWith({
        where: { test_version_id: versionId, id: { in: [second, first] } },
        data: { position: { multiply: -1 } },
      });
      expect(sections.updateMany).toHaveBeenCalledBefore(sections.update);
      expect(sections.update).toHaveBeenCalledTimes(2);
      for (const { id, position } of swapped.slice(0, 2))
        expect(sections.update).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id, test_version_id: versionId },
            data: { position },
          }),
        );
    });
    it('skips unchanged section positions', async () => {
      await patch(reorder, { sectionIds: [first, second, third] }).expect(
        200,
        rows,
      );
      expect(sections.updateMany).not.toHaveBeenCalled();
      expect(sections.update).not.toHaveBeenCalled();
    });
    it('documents both PATCH routes in Swagger', async () => {
      const { body } = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      const prefix = url + '/{testId}/versions/{versionId}/sections/';
      for (const suffix of ['reorder', '{sectionId}']) {
        const op = body.paths[prefix + suffix].patch;
        expect(op.security).toEqual([{ bearer: [] }]);
        expect(Object.keys(op.responses)).toEqual([
          '200',
          '400',
          '401',
          '403',
          '404',
          '409',
        ]);
        const props =
          op.requestBody.content['application/json'].schema.properties;
        expect(Object.keys(props).sort()).toEqual(
          suffix === 'reorder'
            ? ['sectionIds']
            : ['code', 'gradingMode', 'skill', 'suggestedSeconds', 'title'],
        );
      }
    });
  });

  describe('POST question groups', () => {
    const testId = randomUUID(),
      versionId = randomUUID(),
      sectionId = randomUUID(),
      audioId = randomUUID();
    const path =
      url +
      '/' +
      testId +
      '/versions/' +
      versionId +
      '/sections/' +
      sectionId +
      '/question-groups';
    const audio = { kind: 'audio', mime_type: 'audio/mpeg', status: 'ready' };
    const input = {
      position: 1,
      promptMd: '    Markdown  \n',
      audioId,
      transcript: ' Hello! ',
    };
    function send(
      body: object = input,
      role: Role | null = Role.ADMIN,
      endpoint = path,
    ) {
      const req = request(app.getHttpServer()).post(endpoint);
      if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
      return req.send(body);
    }
    function dbError(code: string) {
      return new Prisma.PrismaClientKnownRequestError('mock', {
        code,
        clientVersion: Prisma.prismaVersion.client,
      });
    }
    beforeEach(() => {
      tx.testVersion.update.mockResolvedValue({ id: versionId });
      tx.testSection.findUnique.mockResolvedValue({ id: sectionId });
      tx.mediaAsset.findUnique.mockResolvedValue(audio);
      tx.questionGroup.create.mockImplementation(async ({ data }) => ({
        ...data,
        id: randomUUID(),
      }));
    });
    it('preserves Markdown and binds audio to the requested draft section', async () => {
      const { body } = await send().expect(201);
      expect(createdQuestionGroup.parse(body)).toEqual(body);
      expect(body).toMatchObject({
        position: 1,
        test_version_id: versionId,
        section_id: sectionId,
        prompt_md: input.promptMd,
        transcript: 'Hello!',
        audio_id: audioId,
      });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(tx.testVersion.update.mock.calls[0][0].where).toEqual({
        id: versionId,
        test_id: testId,
        status: 'draft',
        test: { archived_at: null },
      });
      expect(tx.testSection.findUnique.mock.calls[0][0].where).toEqual({
        id: sectionId,
        test_version_id: versionId,
      });
      expect(tx.mediaAsset.findUnique.mock.calls[0][0].where).toEqual({
        id: audioId,
      });
    });
    it('allows a draft group without shared content', async () => {
      const { body } = await send({ position: 2 }).expect(201);
      expect(body).toMatchObject({
        position: 2,
        prompt_md: null,
        audio_id: null,
        transcript: null,
      });
      expect(tx.mediaAsset.findUnique).not.toHaveBeenCalled();
    });
    it.each([
      [null, 401],
      [Role.STUDENT, 403],
      [Role.TEACHER, 403],
    ] as const)('rejects %s', async (role, status) => {
      await send(input, role).expect(status);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it.each([testId, versionId, sectionId])(
      'rejects malformed path ID %s',
      async (id) => {
        await send(input, Role.ADMIN, path.replace(id, 'bad')).expect(400);
        expect(prisma.$transaction).not.toHaveBeenCalled();
      },
    );
    it.each([
      { position: 0 },
      { position: 1.5 },
      { promptMd: ' ' },
      { transcript: '  ' },
      { audioId: 'bad' },
      { sectionId },
    ])('rejects invalid input %j', async (fields) => {
      await send({ ...input, ...fields }).expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it('distinguishes missing and non-editable versions', async () => {
      tx.testVersion.update.mockRejectedValue(dbError('P2025'));
      prisma.testVersion.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: versionId });
      await send().expect(404);
      await send().expect(409);
      expect(tx.testSection.findUnique).not.toHaveBeenCalled();
      expect(tx.questionGroup.create).not.toHaveBeenCalled();
    });
    it('rejects a section from another version before loading media', async () => {
      tx.testSection.findUnique.mockResolvedValue(null);
      await send().expect(404);
      expect(tx.mediaAsset.findUnique).not.toHaveBeenCalled();
      expect(tx.questionGroup.create).not.toHaveBeenCalled();
    });
    it('rejects missing audio', async () => {
      tx.mediaAsset.findUnique.mockResolvedValue(null);
      await send().expect(404);
      expect(tx.questionGroup.create).not.toHaveBeenCalled();
    });
    it.each([
      { kind: 'image' },
      { mime_type: 'audio/unknown' },
      { mime_type: 'video/mp4' },
      { status: 'pending' },
    ])('rejects unavailable audio %j', async (fields) => {
      tx.mediaAsset.findUnique.mockResolvedValue({ ...audio, ...fields });
      await send().expect(409);
      expect(tx.questionGroup.create).not.toHaveBeenCalled();
    });
    it('reports duplicate positions within the section', async () => {
      tx.questionGroup.create.mockRejectedValue(dbError('P2002'));
      const { body } = await send().expect(409);
      expect(body.message).toContain('nhóm câu hỏi');
    });
    it('documents the endpoint in Swagger', async () => {
      const { body } = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      const op =
        body.paths[
          url +
            '/{testId}/versions/{versionId}/sections/{sectionId}/question-groups'
        ].post;
      expect(op.security).toEqual([{ bearer: [] }]);
      expect(op.parameters.map((p: { name: string }) => p.name).sort()).toEqual(
        ['sectionId', 'testId', 'versionId'],
      );
      expect(
        op.requestBody.content['application/json'].schema.required,
      ).toEqual(['position']);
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

  describe('GET question groups', () => {
    const testId = randomUUID(),
      versionId = randomUUID(),
      sectionId = randomUUID(),
      groupId = randomUUID(),
      audioId = randomUUID();
    const list =
      url +
      '/' +
      testId +
      '/versions/' +
      versionId +
      '/sections/' +
      sectionId +
      '/question-groups';
    const detail = list + '/' + groupId;
    const summary = {
      id: groupId,
      test_version_id: versionId,
      section_id: sectionId,
      position: 1,
      audio_id: audioId,
      _count: { questions: 3 },
    };
    const audio = {
      id: audioId,
      mime_type: 'audio/mpeg',
      duration_ms: 4000,
      status: 'ready',
    };
    function read(path: string, role: Role | null = Role.ADMIN) {
      const req = request(app.getHttpServer()).get(path);
      if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
      return req;
    }
    it.each([list, detail])('requires admin on %s', async (path) => {
      await read(path, null).expect(401);
      await read(path, Role.TEACHER).expect(403);
      await read(path, Role.STUDENT).expect(403);
      expect(prisma.testSection.findUnique).not.toHaveBeenCalled();
      expect(prisma.questionGroup.findUnique).not.toHaveBeenCalled();
    });
    it.each([list, detail])('rejects malformed UUIDs on %s', async (path) => {
      for (const id of [testId, versionId, sectionId, groupId].filter((id) =>
        path.includes(id),
      ))
        await read(path.replace(id, 'bad')).expect(400);
      expect(prisma.testSection.findUnique).not.toHaveBeenCalled();
      expect(prisma.questionGroup.findUnique).not.toHaveBeenCalled();
    });
    it('orders summaries and counts questions without fetching their contents', async () => {
      const rows = [
        summary,
        {
          ...summary,
          id: randomUUID(),
          position: 2,
          audio_id: null,
          _count: { questions: 0 },
        },
      ];
      prisma.testSection.findUnique.mockResolvedValue({ questionGroups: rows });
      const { body } = await read(list).expect(200, rows);
      expect(questionGroupList.parse(body)).toEqual(rows);
      const { where, select } = prisma.testSection.findUnique.mock.calls[0][0];
      expect(where).toEqual({
        id: sectionId,
        test_version_id: versionId,
        testVersion: { test_id: testId },
      });
      expect(select.questionGroups.orderBy).toEqual({ position: 'asc' });
      expect(Object.keys(select.questionGroups.select).sort()).toEqual(
        Object.keys(summary).sort(),
      );
      expect(select.questionGroups.select._count.select).toEqual({
        questions: true,
      });
    });
    it('distinguishes an empty section and mismatched parents', async () => {
      prisma.testSection.findUnique.mockImplementation(async ({ where }) =>
        where.id === sectionId &&
        where.test_version_id === versionId &&
        where.testVersion.test_id === testId
          ? { questionGroups: [] }
          : null,
      );
      await read(list).expect(200, []);
      for (const id of [testId, versionId, sectionId])
        await read(list.replace(id, randomUUID())).expect(404);
    });
    it('returns Markdown, transcript, count and limited audio metadata', async () => {
      const fields = {
        ...summary,
        prompt_md: '**Listen**',
        transcript: 'Hello!',
      };
      prisma.questionGroup.findUnique.mockResolvedValue({
        ...fields,
        mediaAsset: audio,
      });
      const { body } = await read(detail).expect(200, { ...fields, audio });
      expect(questionGroupDetail.parse(body)).toEqual(body);
      const { select } = prisma.questionGroup.findUnique.mock.calls[0][0];
      expect(select.mediaAsset.select).toEqual({
        id: true,
        mime_type: true,
        duration_ms: true,
        status: true,
      });
      expect(select._count.select).toEqual({ questions: true });
      expect(select.questions).toBeUndefined();
    });
    it('supports a group without shared content', async () => {
      const fields = {
        ...summary,
        audio_id: null,
        prompt_md: null,
        transcript: null,
      };
      prisma.questionGroup.findUnique.mockResolvedValue({
        ...fields,
        mediaAsset: null,
      });
      await read(detail).expect(200, { ...fields, audio: null });
    });
    it('scopes the group to every path ID', async () => {
      prisma.questionGroup.findUnique.mockResolvedValue(null);
      for (const id of [testId, versionId, sectionId, groupId]) {
        const other = randomUUID();
        await read(detail.replace(id, other)).expect(404);
        const scoped = (value: string) => (value === id ? other : value);
        expect(prisma.questionGroup.findUnique).toHaveBeenLastCalledWith(
          expect.objectContaining({
            where: {
              id: scoped(groupId),
              section_id: scoped(sectionId),
              test_version_id: scoped(versionId),
              testSection: { testVersion: { test_id: scoped(testId) } },
            },
          }),
        );
      }
    });
    it('documents both GET routes in Swagger', async () => {
      const { body } = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      const prefix =
        url +
        '/{testId}/versions/{versionId}/sections/{sectionId}/question-groups';
      for (const suffix of ['', '/{groupId}']) {
        const op = body.paths[prefix + suffix].get;
        expect(op.security).toEqual([{ bearer: [] }]);
        expect(Object.keys(op.responses)).toEqual([
          '200',
          '400',
          '401',
          '403',
          '404',
        ]);
        const schema = op.responses['200'].content['application/json'].schema;
        const fields = (suffix ? schema : schema.items).properties;
        expect(fields._count.properties.questions).toBeDefined();
        for (const field of ['audio', 'prompt_md', 'transcript'])
          expect(field in fields).toBe(Boolean(suffix));
      }
    });
  });

  describe('PATCH question groups', () => {
    const testId = randomUUID(),
      versionId = randomUUID(),
      sectionId = randomUUID(),
      first = randomUUID(),
      second = randomUUID(),
      third = randomUUID(),
      audioId = randomUUID();
    const base =
      url +
      '/' +
      testId +
      '/versions/' +
      versionId +
      '/sections/' +
      sectionId +
      '/question-groups/';
    const edit = base + first,
      reorder = base + 'reorder';
    const change = { promptMd: '    **Listen**  \n', audioId: null };
    const order = { groupIds: [second, first, third] };
    const rows = [first, second, third].map((id, i) => ({
      id,
      position: i + 1,
    }));
    const groups = tx.questionGroup;
    const scope = { test_version_id: versionId, section_id: sectionId };
    function patch(path: string, body: object, role: Role | null = Role.ADMIN) {
      const req = request(app.getHttpServer()).patch(path);
      if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
      return req.send(body);
    }
    function missing() {
      return new Prisma.PrismaClientKnownRequestError('mock', {
        code: 'P2025',
        clientVersion: Prisma.prismaVersion.client,
      });
    }
    beforeEach(() => {
      tx.testVersion.update.mockResolvedValue({ id: versionId });
      tx.testSection.findUnique.mockResolvedValue({ id: sectionId });
      groups.findMany.mockResolvedValue(rows);
      groups.update.mockResolvedValue({
        ...scope,
        id: first,
        position: 1,
        prompt_md: change.promptMd,
        transcript: 'Old',
        audio_id: null,
        mediaAsset: null,
        _count: { questions: 2 },
      });
    });
    it.each([
      { path: edit, body: change },
      { path: reorder, body: order },
    ])('checks roles and path IDs on $path', async ({ path, body }) => {
      await patch(path, body, null).expect(401);
      await patch(path, body, Role.STUDENT).expect(403);
      await patch(path, body, Role.TEACHER).expect(403);
      for (const id of [testId, versionId, sectionId, first].filter((id) =>
        path.includes(id),
      ))
        await patch(path.replace(id, 'bad'), body).expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it.each([
      { path: edit, body: change },
      { path: reorder, body: order },
    ])('checks parent draft and section on $path', async ({ path, body }) => {
      tx.testVersion.update.mockRejectedValueOnce(missing());
      prisma.testVersion.findUnique.mockResolvedValueOnce({ id: versionId });
      await patch(path, body).expect(409);
      expect(tx.testVersion.update.mock.calls[0][0].where).toEqual({
        id: versionId,
        test_id: testId,
        status: 'draft',
        test: { archived_at: null },
      });
      tx.testSection.findUnique.mockResolvedValueOnce(null);
      await patch(path, body).expect(404);
      expect(tx.testSection.findUnique.mock.calls[0][0].where).toEqual({
        id: sectionId,
        test_version_id: versionId,
      });
      expect(groups.update).not.toHaveBeenCalled();
      expect(groups.updateMany).not.toHaveBeenCalled();
    });
    it('preserves Markdown and clears audio without overwriting transcript', async () => {
      const { body } = await patch(edit, change).expect(200);
      expect(questionGroupDetail.parse(body)).toEqual(body);
      expect(body).toMatchObject({ audio: null, transcript: 'Old' });
      const { where, data } = groups.update.mock.calls[0][0];
      expect(where).toEqual({ id: first, ...scope });
      expect(data).toEqual({ prompt_md: change.promptMd, audio_id: null });
      expect(data.transcript).toBeUndefined();
      expect(tx.mediaAsset.findUnique).not.toHaveBeenCalled();
    });
    it('checks replacement audio and trims transcript', async () => {
      const audio = {
        id: audioId,
        status: 'ready',
        mime_type: 'audio/mpeg',
        duration_ms: 3000,
      };
      tx.mediaAsset.findUnique.mockResolvedValue({ ...audio, kind: 'audio' });
      groups.update.mockResolvedValue({ mediaAsset: audio, audio_id: audioId });
      const { body } = await patch(edit, {
        audioId,
        transcript: ' Hello ',
        promptMd: null,
      }).expect(200);
      expect(body.audio).toEqual(audio);
      expect(tx.mediaAsset.findUnique.mock.calls[0][0].where).toEqual({
        id: audioId,
      });
      expect(groups.update.mock.calls[0][0].data).toEqual({
        audio_id: audioId,
        transcript: 'Hello',
        prompt_md: null,
      });
    });
    it('rejects missing or unavailable audio before updating', async () => {
      tx.mediaAsset.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          kind: 'audio',
          mime_type: 'audio/mpeg',
          status: 'pending',
        });
      await patch(edit, { audioId }).expect(404);
      await patch(edit, { audioId }).expect(409);
      expect(groups.update).not.toHaveBeenCalled();
    });
    it('reports missing or foreign groups', async () => {
      groups.update.mockRejectedValueOnce(missing());
      await patch(edit, change).expect(404);
    });
    it.each([
      {},
      { position: 2 },
      { audioId: 'bad' },
      { transcript: ' ' },
      { promptMd: ' ' },
    ])('rejects invalid changes %j', async (body) => {
      await patch(edit, body).expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it.each([
      { groupIds: [] },
      { groupIds: ['bad'] },
      { groupIds: [first, first.toUpperCase(), third] },
    ])('rejects invalid IDs %j', async (body) => {
      await patch(reorder, body).expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it.each([
      { groupIds: [first, second] },
      { groupIds: [first, second, randomUUID()] },
    ])('rejects missing or unrelated groups %j', async (body) => {
      await patch(reorder, body).expect(400);
      expect(groups.updateMany).not.toHaveBeenCalled();
      expect(groups.update).not.toHaveBeenCalled();
    });
    it('swaps only moved groups inside one draft transaction', async () => {
      const swapped = order.groupIds.map((id, i) => ({ id, position: i + 1 }));
      groups.findMany
        .mockResolvedValueOnce(rows)
        .mockResolvedValueOnce(swapped);
      await patch(reorder, order).expect(200, swapped);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(groups.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: scope, orderBy: { position: 'asc' } }),
      );
      expect(groups.updateMany).toHaveBeenCalledWith({
        where: { ...scope, id: { in: [second, first] } },
        data: { position: { multiply: -1 } },
      });
      expect(groups.updateMany).toHaveBeenCalledBefore(groups.update);
      expect(groups.update).toHaveBeenCalledTimes(2);
      for (const { id, position } of swapped.slice(0, 2))
        expect(groups.update).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id, ...scope },
            data: { position },
          }),
        );
    });
    it('does not rewrite unchanged positions', async () => {
      await patch(reorder, { groupIds: [first, second, third] }).expect(
        200,
        rows,
      );
      expect(groups.updateMany).not.toHaveBeenCalled();
      expect(groups.update).not.toHaveBeenCalled();
    });
    it('documents both operations in Swagger', async () => {
      const { body } = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      const prefix =
        url +
        '/{testId}/versions/{versionId}/sections/{sectionId}/question-groups/';
      for (const suffix of ['reorder', '{groupId}']) {
        const op = body.paths[prefix + suffix].patch;
        expect(op.security).toEqual([{ bearer: [] }]);
        expect(Object.keys(op.responses)).toEqual([
          '200',
          '400',
          '401',
          '403',
          '404',
          '409',
        ]);
        expect(
          Object.keys(
            op.requestBody.content['application/json'].schema.properties,
          ).sort(),
        ).toEqual(
          suffix === 'reorder'
            ? ['groupIds']
            : ['audioId', 'promptMd', 'transcript'],
        );
      }
    });
  });

  describe('POST questions', () => {
    const testId = randomUUID(),
      versionId = randomUUID(),
      sectionId = randomUUID(),
      groupId = randomUUID(),
      imageId = randomUUID();
    const path =
      url +
      '/' +
      testId +
      '/versions/' +
      versionId +
      '/sections/' +
      sectionId +
      '/question-groups/' +
      groupId +
      '/questions';
    const common = {
      position: 1,
      promptMd: '    She ___ to work every day.  \n',
    };
    const choice = { ...common, type: 'choice', choices: [' go ', 'goes'] };
    const manual = { testSection: { grading_mode: 'manual' } };
    function send(
      body: object = choice,
      role: Role | null = Role.ADMIN,
      endpoint = path,
    ) {
      const req = request(app.getHttpServer()).post(endpoint);
      if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
      return req.send(body);
    }
    function failure(code: string) {
      return new Prisma.PrismaClientKnownRequestError('mock', {
        code,
        clientVersion: Prisma.prismaVersion.client,
      });
    }
    beforeEach(() => {
      tx.testVersion.update.mockResolvedValue({ id: versionId });
      tx.questionGroup.findUnique.mockResolvedValue({
        testSection: { grading_mode: 'auto' },
      });
      tx.question.create.mockImplementation(async ({ data }) => ({
        id: randomUUID(),
        choice_config: null,
        ...data,
        max_points: new Prisma.Decimal(data.max_points),
      }));
    });
    it('scopes new questions to the draft group, preserving Markdown and applying defaults', async () => {
      const { body } = await send().expect(201);
      expect(createdQuestion.parse(body)).toEqual(body);
      expect(body).toMatchObject({
        test_version_id: versionId,
        section_id: sectionId,
        group_id: groupId,
        type: 'choice',
        subtype: 'single',
        prompt_md: common.promptMd,
        choice_config: { choices: ['go', 'goes'] },
        image_id: null,
        max_points: 10,
      });
      expect(tx.testVersion.update.mock.calls[0][0].where).toEqual({
        id: versionId,
        test_id: testId,
        status: 'draft',
        test: { archived_at: null },
      });
      expect(tx.questionGroup.findUnique.mock.calls[0][0].where).toEqual({
        id: groupId,
        section_id: sectionId,
        test_version_id: versionId,
      });
      expect(tx.mediaAsset.findUnique).not.toHaveBeenCalled();
    });
    it('accepts multiple selection, fractional points and a ready image', async () => {
      tx.mediaAsset.findUnique.mockResolvedValue({
        kind: 'image',
        mime_type: 'image/png',
        status: 'ready',
      });
      const { body } = await send({
        ...choice,
        subtype: 'multiple',
        imageId,
        maxPoints: 1.25,
      }).expect(201);
      expect(body).toMatchObject({
        subtype: 'multiple',
        image_id: imageId,
        max_points: 1.25,
      });
      expect(tx.mediaAsset.findUnique.mock.calls[0][0].where).toEqual({
        id: imageId,
      });
    });
    it.each(['fill_blank', 'essay'])(
      'supports %s without choices',
      async (type) => {
        if (type === 'essay')
          tx.questionGroup.findUnique.mockResolvedValue(manual);
        const { body } = await send({ ...common, type }).expect(201);
        expect(body).toMatchObject({
          type,
          subtype: 'text',
          choice_config: null,
        });
      },
    );
    it('rejects essays in auto-graded sections', async () => {
      await send({ ...common, type: 'essay' }).expect(409);
      expect(tx.question.create).not.toHaveBeenCalled();
    });
    it.each([
      [null, 401],
      [Role.STUDENT, 403],
      [Role.TEACHER, 403],
    ] as const)('rejects %s', async (role, code) => {
      await send(choice, role).expect(code);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it('checks all four path parameters', async () => {
      for (const id of [testId, versionId, sectionId, groupId])
        await send(choice, Role.ADMIN, path.replace(id, 'bad')).expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it.each([
      { position: 0 },
      { promptMd: ' ' },
      { type: 'bad' },
      { subtype: 'text' },
      { choices: undefined },
      { choices: ['A'] },
      { choices: [' A', 'A '] },
      { choices: ['A', ' '] },
      { type: 'fill_blank' },
      { type: 'essay', subtype: 'single', choices: undefined },
      { imageId: 'bad' },
      { maxPoints: 0 },
      { maxPoints: 1.001 },
      { maxPoints: 1000000 },
      { answerKey: 'A' },
    ])('rejects invalid question fields %j', async (fields) => {
      await send({ ...choice, ...fields }).expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it('blocks missing and non-editable versions', async () => {
      tx.testVersion.update.mockRejectedValue(failure('P2025'));
      prisma.testVersion.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: versionId });
      await send().expect(404);
      await send().expect(409);
      expect(tx.question.create).not.toHaveBeenCalled();
    });
    it('rejects a foreign group', async () => {
      tx.questionGroup.findUnique.mockResolvedValue(null);
      await send().expect(404);
      expect(tx.question.create).not.toHaveBeenCalled();
    });
    it('rejects missing, unsuitable and unavailable images', async () => {
      tx.mediaAsset.findUnique.mockResolvedValueOnce(null);
      await send({ ...choice, imageId }).expect(404);
      for (const fields of [
        { kind: 'audio' },
        { mime_type: 'image/svg+xml' },
        { mime_type: 'video/mp4' },
        { status: 'pending' },
      ]) {
        tx.mediaAsset.findUnique.mockResolvedValueOnce({
          kind: 'image',
          status: 'ready',
          mime_type: 'image/png',
          ...fields,
        });
        await send({ ...choice, imageId }).expect(409);
      }
      expect(tx.question.create).not.toHaveBeenCalled();
    });
    it('returns 409 for duplicate positions', async () => {
      tx.question.create.mockRejectedValue(failure('P2002'));
      await send().expect(409);
    });
    it('documents the question endpoint in Swagger', async () => {
      const { body } = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      const op =
        body.paths[
          url +
            '/{testId}/versions/{versionId}/sections/{sectionId}/question-groups/{groupId}/questions'
        ].post;
      expect(op.security).toEqual([{ bearer: [] }]);
      expect(op.parameters.map((p: { name: string }) => p.name).sort()).toEqual(
        ['groupId', 'sectionId', 'testId', 'versionId'],
      );
      expect(Object.keys(op.responses)).toEqual([
        '201',
        '400',
        '401',
        '403',
        '404',
        '409',
      ]);
      expect(
        op.requestBody.content['application/json'].schema.required.sort(),
      ).toEqual(['position', 'promptMd', 'type']);
    });
  });

  describe('GET admin questions', () => {
    const testId = randomUUID(),
      versionId = randomUUID(),
      sectionId = randomUUID(),
      groupId = randomUUID(),
      questionId = randomUUID();
    const list =
      url +
      '/' +
      testId +
      '/versions/' +
      versionId +
      '/sections/' +
      sectionId +
      '/question-groups/' +
      groupId +
      '/questions';
    const detail = list + '/' + questionId;
    const scope = {
      id: groupId,
      section_id: sectionId,
      test_version_id: versionId,
      testSection: { testVersion: { test_id: testId } },
    };
    const image = { id: randomUUID(), mime_type: 'image/png', status: 'ready' };
    const fields = {
      id: questionId,
      test_version_id: versionId,
      section_id: sectionId,
      group_id: groupId,
      position: 1,
      type: 'choice',
      subtype: 'single',
      prompt_md: '**Choose**',
      image_id: image.id,
      choice_config: { choices: ['go', 'goes'] },
    };
    const row = {
      ...fields,
      max_points: new Prisma.Decimal('1.25'),
      _count: { answerKeys: 1 },
    };
    function get(path: string, role: Role | null = Role.ADMIN) {
      const req = request(app.getHttpServer()).get(path);
      if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
      return req;
    }
    it.each([list, detail])('requires admin for %s', async (path) => {
      await get(path, null).expect(401);
      await get(path, Role.STUDENT).expect(403);
      await get(path, Role.TEACHER).expect(403);
      expect(prisma.questionGroup.findUnique).not.toHaveBeenCalled();
      expect(prisma.question.findUnique).not.toHaveBeenCalled();
    });
    it.each([list, detail])('validates every UUID for %s', async (path) => {
      for (const id of [
        testId,
        versionId,
        sectionId,
        groupId,
        questionId,
      ].filter((id) => path.includes(id)))
        await get(path.replace(id, 'bad')).expect(400);
      expect(prisma.questionGroup.findUnique).not.toHaveBeenCalled();
      expect(prisma.question.findUnique).not.toHaveBeenCalled();
    });
    it('orders the group and reports answer presence without fetching answer records', async () => {
      const second = {
        ...row,
        id: randomUUID(),
        position: 2,
        type: 'fill_blank',
        subtype: 'text',
        choice_config: null,
        image_id: null,
        _count: { answerKeys: 0 },
      };
      prisma.questionGroup.findUnique.mockResolvedValue({
        questions: [row, second],
      });
      const { body } = await get(list).expect(200);
      expect(questionList.parse(body)).toEqual(body);
      expect(body[0]).toEqual({
        ...fields,
        max_points: 1.25,
        has_answer_key: true,
      });
      expect(body[1]).toMatchObject({
        position: 2,
        choice_config: null,
        has_answer_key: false,
      });
      const { where, select } =
        prisma.questionGroup.findUnique.mock.calls[0][0];
      expect(where).toEqual(scope);
      expect(select.questions.orderBy).toEqual({ position: 'asc' });
      expect(select.questions.select._count.select).toEqual({
        answerKeys: true,
      });
      expect(select.questions.select).not.toHaveProperty('answerKeys');
    });
    it('distinguishes an empty group from an unrelated one', async () => {
      prisma.questionGroup.findUnique
        .mockResolvedValueOnce({ questions: [] })
        .mockResolvedValueOnce(null);
      await get(list).expect(200, []);
      await get(list.replace(sectionId, randomUUID())).expect(404);
    });
    it('returns limited image metadata and numeric points in detail', async () => {
      prisma.question.findUnique.mockResolvedValue({
        ...row,
        mediaAsset: image,
      });
      const { body } = await get(detail).expect(200);
      expect(questionDetail.parse(body)).toEqual(body);
      expect(body).toEqual({
        ...fields,
        max_points: 1.25,
        has_answer_key: true,
        image,
      });
      const { where, select } = prisma.question.findUnique.mock.calls[0][0];
      expect(where).toEqual({ id: questionId, questionGroup: scope });
      expect(select.mediaAsset.select).toEqual({
        id: true,
        mime_type: true,
        status: true,
      });
      expect(select._count.select).toEqual({ answerKeys: true });
      expect(select).not.toHaveProperty('answerKeys');
    });
    it('supports missing image and answer key', async () => {
      prisma.question.findUnique.mockResolvedValue({
        ...row,
        image_id: null,
        mediaAsset: null,
        _count: { answerKeys: 0 },
      });
      const { body } = await get(detail).expect(200);
      expect(body).toMatchObject({
        image: null,
        image_id: null,
        has_answer_key: false,
      });
    });
    it('scopes question detail to every parent', async () => {
      prisma.question.findUnique.mockResolvedValue(null);
      for (const id of [testId, versionId, sectionId, groupId, questionId]) {
        const other = randomUUID();
        const scoped = (value: string) => (value === id ? other : value);
        await get(detail.replace(id, other)).expect(404);
        expect(prisma.question.findUnique).toHaveBeenLastCalledWith(
          expect.objectContaining({
            where: {
              id: scoped(questionId),
              questionGroup: {
                id: scoped(groupId),
                section_id: scoped(sectionId),
                test_version_id: scoped(versionId),
                testSection: { testVersion: { test_id: scoped(testId) } },
              },
            },
          }),
        );
      }
    });
    it('documents both reads without exposing answer keys', async () => {
      const { body } = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      const prefix =
        url +
        '/{testId}/versions/{versionId}/sections/{sectionId}/question-groups/{groupId}/questions';
      for (const suffix of ['', '/{questionId}']) {
        const op = body.paths[prefix + suffix].get;
        expect(op.security).toEqual([{ bearer: [] }]);
        expect(Object.keys(op.responses)).toEqual([
          '200',
          '400',
          '401',
          '403',
          '404',
        ]);
        const schema = op.responses['200'].content['application/json'].schema;
        const props = (suffix ? schema : schema.items).properties;
        expect(props.has_answer_key).toBeDefined();
        expect(props).not.toHaveProperty('answerKeys');
        expect('image' in props).toBe(Boolean(suffix));
      }
    });
  });

  describe('PATCH questions', () => {
    const testId = randomUUID(),
      versionId = randomUUID(),
      sectionId = randomUUID(),
      groupId = randomUUID(),
      first = randomUUID(),
      second = randomUUID(),
      third = randomUUID();
    const base =
      url +
      '/' +
      testId +
      '/versions/' +
      versionId +
      '/sections/' +
      sectionId +
      '/question-groups/' +
      groupId +
      '/questions/';
    const edit = base + first,
      reorder = base + 'reorder';
    const change = { promptMd: '    **Question**  \n', imageId: null };
    const order = { questionIds: [second, first, third] };
    const scope = {
      test_version_id: versionId,
      section_id: sectionId,
      group_id: groupId,
    };
    const parent = {
      id: groupId,
      section_id: sectionId,
      test_version_id: versionId,
      testSection: { testVersion: { test_id: testId } },
    };
    const rows = [first, second, third].map((id, i) => ({
      ...scope,
      id,
      position: i + 1,
      type: 'choice',
      subtype: 'single',
      prompt_md: 'Old',
      image_id: null,
      choice_config: { choices: ['A', 'B'] },
      max_points: new Prisma.Decimal(2.5),
      _count: { answerKeys: i === 1 ? 1 : 0 },
    }));
    const q = tx.question;
    function patch(path: string, body: object, role: Role | null = Role.ADMIN) {
      const req = request(app.getHttpServer()).patch(path);
      if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
      return req.send(body);
    }
    beforeEach(() => {
      tx.testVersion.update.mockResolvedValue({ id: versionId });
      tx.questionGroup.findUnique.mockResolvedValue({ questions: rows });
      q.findUnique.mockResolvedValue(rows[0]);
      q.update.mockImplementation(async ({ data }) => ({
        ...rows[0],
        ...data,
        max_points: new Prisma.Decimal(data.max_points ?? 2.5),
        mediaAsset: null,
      }));
    });
    it.each([
      { path: edit, body: change },
      { path: reorder, body: order },
    ])('checks roles and path IDs on $path', async ({ path, body }) => {
      await patch(path, body, null).expect(401);
      for (const role of [Role.STUDENT, Role.TEACHER])
        await patch(path, body, role).expect(403);
      for (const id of [testId, versionId, sectionId, groupId, first].filter(
        (id) => path.includes(id),
      ))
        await patch(path.replace(id, 'bad'), body).expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it.each([
      { path: edit, body: change },
      { path: reorder, body: order },
    ])('locks the matching editable draft on $path', async ({ path, body }) => {
      tx.testVersion.update.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('mock', {
          code: 'P2025',
          clientVersion: Prisma.prismaVersion.client,
        }),
      );
      prisma.testVersion.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: versionId });
      await patch(path, body).expect(404);
      await patch(path, body).expect(409);
      expect(tx.testVersion.update.mock.calls[0][0].where).toEqual({
        id: versionId,
        test_id: testId,
        status: 'draft',
        test: { archived_at: null },
      });
      expect(q.update).not.toHaveBeenCalled();
      expect(q.updateMany).not.toHaveBeenCalled();
    });
    it('preserves Markdown and existing points while clearing the image', async () => {
      const { body } = await patch(edit, change).expect(200);
      expect(questionDetail.parse(body)).toEqual(body);
      expect(body.max_points).toBe(2.5);
      expect(q.update.mock.calls[0][0].data).toStrictEqual({
        prompt_md: change.promptMd,
        image_id: null,
      });
      expect(q.update.mock.calls[0][0].where).toEqual({
        id: first,
        questionGroup: parent,
      });
      expect(tx.mediaAsset.findUnique).not.toHaveBeenCalled();
    });
    it('changes choices and decimal points on an unkeyed question', async () => {
      const { body } = await patch(edit, {
        choices: [' C ', 'D'],
        maxPoints: 1.25,
      }).expect(200);
      expect(body).toMatchObject({
        choice_config: { choices: ['C', 'D'] },
        max_points: 1.25,
      });
    });
    it('blocks changing options on keyed or non-choice questions', async () => {
      q.findUnique
        .mockResolvedValueOnce(rows[1])
        .mockResolvedValueOnce({ ...rows[0], type: 'essay' });
      await patch(edit, { choices: ['B', 'A'] }).expect(409);
      await patch(edit, { choices: ['A', 'B'] }).expect(400);
      expect(q.update).not.toHaveBeenCalled();
    });
    it('requires a ready image for replacements', async () => {
      const imageId = randomUUID();
      const image = { kind: 'image', mime_type: 'image/png', status: 'ready' };
      tx.mediaAsset.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ ...image, status: 'pending' })
        .mockResolvedValueOnce(image);
      await patch(edit, { imageId }).expect(404);
      await patch(edit, { imageId }).expect(409);
      await patch(edit, { imageId }).expect(200);
      expect(q.update).toHaveBeenCalledTimes(1);
      expect(q.update.mock.calls[0][0].data).toStrictEqual({
        image_id: imageId,
      });
    });
    it('rejects unknown or unrelated groups and questions', async () => {
      tx.questionGroup.findUnique.mockResolvedValue(null);
      q.findUnique.mockResolvedValue(null);
      await patch(edit, change).expect(404);
      await patch(reorder, order).expect(404);
      expect(q.findUnique.mock.calls[0][0].where).toEqual({
        id: first,
        questionGroup: parent,
      });
      expect(tx.questionGroup.findUnique.mock.calls[0][0].where).toEqual(
        parent,
      );
      expect(q.update).not.toHaveBeenCalled();
    });
    it.each([
      {},
      { position: 1 },
      { type: 'essay' },
      { promptMd: ' ' },
      { maxPoints: 0 },
      { maxPoints: 1.005 },
      { choices: ['A', ' A'] },
      { imageId: 'bad' },
    ])('rejects invalid edits %j', async (body) => {
      await patch(edit, body).expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it.each([
      { questionIds: [] },
      { questionIds: ['bad'] },
      { questionIds: [first, first.toUpperCase(), third] },
      { questionIds: [first, second] },
      { questionIds: [first, second, randomUUID()] },
    ])('rejects invalid order %j', async (body) => {
      await patch(reorder, body).expect(400);
      expect(q.updateMany).not.toHaveBeenCalled();
      expect(q.update).not.toHaveBeenCalled();
    });
    it('swaps positions in one transaction without rewriting keys or unchanged questions', async () => {
      const swapped = [rows[1], rows[0], rows[2]].map((row, i) => ({
        ...row,
        position: i + 1,
      }));
      tx.questionGroup.findUnique
        .mockResolvedValueOnce({ questions: rows })
        .mockResolvedValueOnce({ questions: swapped });
      const { body } = await patch(reorder, order).expect(200);
      expect(questionList.parse(body)).toEqual(body);
      expect(body[0]).toMatchObject({
        id: second,
        position: 1,
        has_answer_key: true,
      });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(q.updateMany).toHaveBeenCalledWith({
        where: { ...scope, id: { in: [second, first] } },
        data: { position: { multiply: -1 } },
      });
      expect(q.updateMany).toHaveBeenCalledBefore(q.update);
      expect(q.update).toHaveBeenCalledTimes(2);
      for (const { id, position } of swapped.slice(0, 2))
        expect(q.update).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { ...scope, id },
            data: { position },
          }),
        );
    });
    it('does not rewrite unchanged positions', async () => {
      await patch(reorder, { questionIds: [first, second, third] }).expect(200);
      expect(q.updateMany).not.toHaveBeenCalled();
      expect(q.update).not.toHaveBeenCalled();
    });
    it('documents the editable fields and order in Swagger', async () => {
      const { body } = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      const prefix =
        url +
        '/{testId}/versions/{versionId}/sections/{sectionId}/question-groups/{groupId}/questions/';
      for (const suffix of ['reorder', '{questionId}']) {
        const op = body.paths[prefix + suffix].patch;
        expect(op.security).toEqual([{ bearer: [] }]);
        expect(Object.keys(op.responses)).toEqual([
          '200',
          '400',
          '401',
          '403',
          '404',
          '409',
        ]);
        expect(
          Object.keys(
            op.requestBody.content['application/json'].schema.properties,
          ).sort(),
        ).toEqual(
          suffix === 'reorder'
            ? ['questionIds']
            : ['choices', 'imageId', 'maxPoints', 'promptMd'],
        );
      }
    });
  });

  describe('PUT answer key', () => {
    const testId = randomUUID(),
      versionId = randomUUID(),
      sectionId = randomUUID(),
      groupId = randomUUID(),
      questionId = randomUUID();
    const path =
      url +
      '/' +
      testId +
      '/versions/' +
      versionId +
      '/sections/' +
      sectionId +
      '/question-groups/' +
      groupId +
      '/questions/' +
      questionId +
      '/answer-key';
    const single = {
      type: 'choice',
      subtype: 'single',
      choice_config: { choices: ['go', 'goes', 'gone'] },
    };
    const fill = { type: 'fill_blank', subtype: 'text', choice_config: null };
    const input = {
      keyData: { correctIndexes: [1] },
      explanationMd: '    **goes**  \n',
    };
    function put(
      body: object = input,
      role: Role | null = Role.ADMIN,
      endpoint = path,
    ) {
      const req = request(app.getHttpServer()).put(endpoint);
      if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
      return req.send(body);
    }
    beforeEach(() => {
      tx.testVersion.update.mockResolvedValue({ id: versionId });
      tx.question.findUnique.mockResolvedValue(single);
      tx.answerKey.upsert.mockImplementation(async ({ create }) => create);
    });
    it('sets one scoped answer and preserves Markdown, then replaces the same key', async () => {
      const { body } = await put().expect(200);
      expect(answerKeyResponse.parse(body)).toEqual({
        question_id: questionId,
        key_data: input.keyData,
        explanation_md: input.explanationMd,
      });
      expect(tx.testVersion.update.mock.calls[0][0].where).toEqual({
        id: versionId,
        test_id: testId,
        status: 'draft',
        test: { archived_at: null },
      });
      expect(tx.question.findUnique.mock.calls[0][0].where).toEqual({
        id: questionId,
        group_id: groupId,
        section_id: sectionId,
        test_version_id: versionId,
      });
      expect(tx.testVersion.update).toHaveBeenCalledBefore(tx.answerKey.upsert);
      await put({ keyData: { correctIndexes: [0] } }).expect(200);
      const args = tx.answerKey.upsert.mock.calls[1][0];
      expect(args.where).toEqual({ question_id: questionId });
      expect(args.update).toEqual({
        key_data: { correctIndexes: [0] },
        explanation_md: null,
      });
      expect(args.create).toEqual({ ...args.where, ...args.update });
    });
    it('normalizes multiple answers into index order', async () => {
      tx.question.findUnique.mockResolvedValue({
        ...single,
        subtype: 'multiple',
      });
      const { body } = await put({
        keyData: { correctIndexes: [2, 0] },
      }).expect(200);
      expect(body.key_data).toEqual({ correctIndexes: [0, 2] });
    });
    it('trims alternative fill answers', async () => {
      tx.question.findUnique.mockResolvedValue(fill);
      const { body } = await put({
        keyData: { acceptedAnswers: [' colour ', 'color'] },
        explanationMd: null,
      }).expect(200);
      expect(body.key_data).toEqual({ acceptedAnswers: ['colour', 'color'] });
    });
    it.each([
      [null, 401],
      [Role.STUDENT, 403],
      [Role.TEACHER, 403],
    ] as const)('blocks %s', async (role, status) => {
      await put(input, role).expect(status);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it('validates each path parameter', async () => {
      for (const id of [testId, versionId, sectionId, groupId, questionId])
        await put(input, Role.ADMIN, path.replace(id, 'bad')).expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it.each([
      {},
      { correctIndexes: [] },
      { correctIndexes: [-1] },
      { correctIndexes: [1.2] },
      { correctIndexes: [0, 0] },
      { correctIndexes: [3] },
      { correctIndexes: [0, 1] },
      { correctIndexes: [0], acceptedAnswers: ['go'] },
      { acceptedAnswers: ['go'] },
      { acceptedAnswers: [' '] },
      { acceptedAnswers: ['go', ' go '] },
    ])('rejects invalid or mismatched keys %j', async (keyData) => {
      await put({ keyData }).expect(400);
      expect(tx.answerKey.upsert).not.toHaveBeenCalled();
    });
    it('rejects blank explanations and user-supplied question IDs', async () => {
      await put({ ...input, explanationMd: ' ' }).expect(400);
      await put({ ...input, questionId }).expect(400);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it('validates multiple, fill, malformed and manual questions against stored type', async () => {
      tx.question.findUnique
        .mockResolvedValueOnce({ ...single, subtype: 'multiple' })
        .mockResolvedValueOnce(fill)
        .mockResolvedValueOnce({ ...single, choice_config: null })
        .mockResolvedValueOnce({ ...fill, type: 'essay' });
      await put().expect(400);
      await put().expect(400);
      await put().expect(409);
      await put().expect(409);
      expect(tx.answerKey.upsert).not.toHaveBeenCalled();
    });
    it('blocks missing and locked drafts and questions outside the group', async () => {
      const missing = new Prisma.PrismaClientKnownRequestError('mock', {
        code: 'P2025',
        clientVersion: Prisma.prismaVersion.client,
      });
      tx.testVersion.update
        .mockRejectedValueOnce(missing)
        .mockRejectedValueOnce(missing);
      prisma.testVersion.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: versionId });
      await put().expect(404);
      await put().expect(409);
      tx.question.findUnique.mockResolvedValueOnce(null);
      await put().expect(404);
      expect(tx.answerKey.upsert).not.toHaveBeenCalled();
    });
    it('documents both key formats and admin responses', async () => {
      const { body } = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      const op =
        body.paths[
          url +
            '/{testId}/versions/{versionId}/sections/{sectionId}/question-groups/{groupId}/questions/{questionId}/answer-key'
        ].put;
      expect(op.security).toEqual([{ bearer: [] }]);
      expect(Object.keys(op.responses)).toEqual([
        '200',
        '400',
        '401',
        '403',
        '404',
        '409',
      ]);
      const schema = JSON.stringify(op.requestBody);
      expect(schema).toContain('correctIndexes');
      expect(schema).toContain('acceptedAnswers');
    });
  });

  describe('GET and DELETE answer key', () => {
    const testId = randomUUID(),
      versionId = randomUUID(),
      sectionId = randomUUID(),
      groupId = randomUUID(),
      questionId = randomUUID();
    const questionPath =
      url +
      '/' +
      testId +
      '/versions/' +
      versionId +
      '/sections/' +
      sectionId +
      '/question-groups/' +
      groupId +
      '/questions/' +
      questionId;
    const path = questionPath + '/answer-key';
    const key = {
      question_id: questionId,
      key_data: { correctIndexes: [1] },
      explanation_md: '**B**',
    };
    const scope = {
      question_id: questionId,
      question: {
        group_id: groupId,
        section_id: sectionId,
        test_version_id: versionId,
        questionGroup: { testSection: { testVersion: { test_id: testId } } },
      },
    };
    function call(
      method: 'get' | 'delete',
      role: Role | null = Role.ADMIN,
      endpoint = path,
    ) {
      const client = request(app.getHttpServer());
      const req =
        method === 'get' ? client.get(endpoint) : client.delete(endpoint);
      if (role) req.set('Authorization', 'Bearer ' + tokens.get(role));
      return req;
    }
    beforeEach(() => {
      tx.testVersion.update.mockResolvedValue({ id: versionId });
    });
    it.each(['get', 'delete'] as const)(
      'protects %s and validates all UUIDs',
      async (method) => {
        await call(method, null).expect(401);
        await call(method, Role.STUDENT).expect(403);
        await call(method, Role.TEACHER).expect(403);
        for (const id of [testId, versionId, sectionId, groupId, questionId])
          await call(method, Role.ADMIN, path.replace(id, 'bad')).expect(400);
        expect(prisma.answerKey.findUnique).not.toHaveBeenCalled();
        expect(prisma.$transaction).not.toHaveBeenCalled();
      },
    );
    it('reads only the scoped answer and explanation with caching disabled', async () => {
      prisma.answerKey.findUnique.mockResolvedValue(key);
      const { body } = await call('get')
        .expect('Cache-Control', 'private, no-store')
        .expect(200, key);
      expect(answerKeyResponse.parse(body)).toEqual(key);
      expect(prisma.answerKey.findUnique).toHaveBeenCalledWith({
        where: scope,
        select: { question_id: true, key_data: true, explanation_md: true },
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
    it('returns 404 for missing or mismatched keys', async () => {
      prisma.answerKey.findUnique.mockResolvedValue(null);
      tx.answerKey.deleteMany.mockResolvedValue({ count: 0 });
      await call('get').expect(404);
      await call('delete').expect(404);
      expect(tx.answerKey.deleteMany).toHaveBeenCalledWith({ where: scope });
    });
    it('blocks deletion when the draft is missing, published or archived', async () => {
      tx.testVersion.update.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('mock', {
          code: 'P2025',
          clientVersion: Prisma.prismaVersion.client,
        }),
      );
      prisma.testVersion.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: versionId });
      await call('delete').expect(404);
      await call('delete').expect(409);
      expect(tx.testVersion.update.mock.calls[0][0].where).toEqual({
        id: versionId,
        test_id: testId,
        status: 'draft',
        test: { archived_at: null },
      });
      expect(tx.answerKey.deleteMany).not.toHaveBeenCalled();
    });
    it('removes the key once and allows editing choices again', async () => {
      let keyed = true;
      tx.answerKey.deleteMany.mockImplementation(async () => {
        const count = Number(keyed);
        keyed = false;
        return { count };
      });
      prisma.answerKey.findUnique.mockImplementation(async () =>
        keyed ? key : null,
      );
      tx.question.findUnique.mockImplementation(async () => ({
        type: 'choice',
        _count: { answerKeys: Number(keyed) },
      }));
      tx.question.update.mockResolvedValue({
        id: questionId,
        mediaAsset: null,
        max_points: new Prisma.Decimal(1),
        _count: { answerKeys: 0 },
      });
      function edit() {
        return request(app.getHttpServer())
          .patch(questionPath)
          .set('Authorization', 'Bearer ' + tokens.get(Role.ADMIN))
          .send({ choices: ['new A', 'new B'] });
      }
      await edit().expect(409);
      await call('delete').expect(204, '');
      expect(tx.answerKey.deleteMany).toHaveBeenCalledWith({ where: scope });
      expect(tx.question.update).not.toHaveBeenCalled();
      await call('get').expect(404);
      await call('delete').expect(404);
      const { body } = await edit().expect(200);
      expect(body.has_answer_key).toBe(false);
      expect(tx.question.update).toHaveBeenCalledTimes(1);
    });
    it('documents both operations and no-content deletion', async () => {
      const { body } = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      const ops =
        body.paths[
          url +
            '/{testId}/versions/{versionId}/sections/{sectionId}/question-groups/{groupId}/questions/{questionId}/answer-key'
        ];
      for (const op of [ops.get, ops.delete])
        expect(op.security).toEqual([{ bearer: [] }]);
      expect(Object.keys(ops.get.responses)).toEqual([
        '200',
        '400',
        '401',
        '403',
        '404',
      ]);
      expect(Object.keys(ops.delete.responses)).toEqual([
        '204',
        '400',
        '401',
        '403',
        '404',
        '409',
      ]);
    });
  });
});

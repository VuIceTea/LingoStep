import { httpFixture, securityFixture } from './fixtures.js';
import { randomUUID } from 'node:crypto';
import { PasswordHasher } from '@nestjs/authentication';
import {
  type INestApplication,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { ExamTypeStatus } from '../src/common/enums/exam-type-status.enum.js';
import { Role } from '../src/common/enums/role.enum.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('AdminExamTypes (e2e)', () => {
  let app: INestApplication<App>;
  let passwordHash: string;

  const password = randomUUID();
  const baseUrl = '/api/v1/admin/exam-types';
  const examTypeId = randomUUID();
  const accounts = [Role.STUDENT, Role.ADMIN].map((role) => ({
    id: randomUUID(),
    email: `${role}@example.com`,
    display_name: role,
    email_verified_at: null,
    status: 'active',
    roles: [{ role }],
  }));

  const tx = {
    loginLock: securityFixture().loginLock,
    $queryRaw: async () => [],
    session: { upsert: vi.fn() },
    refreshToken: { create: vi.fn() },
  };

  const mockPrisma = {
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
    },
    examType: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    $transaction: vi.fn(),
  };

  beforeAll(async () => {
    const moduleFixture = await httpFixture(Test.createTestingModule({
      imports: [AppModule],
    }))
      .overrideProvider(PrismaService)
      .useValue(Object.assign(mockPrisma, securityFixture(), { permissionRevision: { findFirst: async () => null } }))
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    passwordHash = await app.get(PasswordHasher).hash(password);
  });

  beforeEach(() => {
    vi.resetAllMocks();

    mockPrisma.user.findUnique.mockImplementation(async ({ where }) => {
      const user = accounts.find((account) => account.email === where.email);
      return user
        ? { id: user.id, status: user.status, roles: user.roles, password_hash: passwordHash }
        : null;
    });

    // Tra cứu đúng tài khoản theo ID trong JWT, kể cả khi có nhiều token.
    mockPrisma.user.findFirst.mockImplementation(
      async ({ where }) =>
        accounts.find(
          (account) =>
            account.id === where.id && account.status === where.status,
        ) ?? null,
    );

    tx.session.upsert.mockResolvedValue({ id: randomUUID() });
    tx.refreshToken.create.mockResolvedValue({});
    mockPrisma.$transaction.mockImplementation(async (operations) => {
      if (Array.isArray(operations)) return Promise.all(operations);
      return operations(tx);
    });
  });

  afterAll(async () => {
    await app?.close();
  });

  async function loginAs(role: Role.STUDENT | Role.ADMIN): Promise<string> {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: `${role}@example.com`, password })
      .expect(200);

    expect(response.body.accessToken).toEqual(expect.any(String));
    expect(response.body.accessToken).toBeTruthy();
    return response.body.accessToken;
  }

  describe('Student authorization', () => {
    let authorization: string;

    beforeEach(async () => {
      authorization = `Bearer ${await loginAs(Role.STUDENT)}`;
    });

    it('rejects listing exam types in the admin panel', async () => {
      await request(app.getHttpServer())
        .get(baseUrl)
        .set('Authorization', authorization)
        .expect(403);

      expect(mockPrisma.examType.findMany).not.toHaveBeenCalled();
      expect(mockPrisma.examType.count).not.toHaveBeenCalled();
    });

    it('rejects viewing admin exam type details', async () => {
      await request(app.getHttpServer())
        .get(`${baseUrl}/${examTypeId}`)
        .set('Authorization', authorization)
        .expect(403);

      expect(mockPrisma.examType.findUnique).not.toHaveBeenCalled();
    });

    it('rejects creating an exam type', async () => {
      await request(app.getHttpServer())
        .post(baseUrl)
        .set('Authorization', authorization)
        .send({ code: 'IELTS', name: 'IELTS Academic' })
        .expect(403);

      expect(mockPrisma.examType.create).not.toHaveBeenCalled();
    });

    it('rejects editing an exam type', async () => {
      await request(app.getHttpServer())
        .patch(`${baseUrl}/${examTypeId}`)
        .set('Authorization', authorization)
        .send({ name: 'TOEIC Listening & Reading' })
        .expect(403);

      expect(mockPrisma.examType.update).not.toHaveBeenCalled();
    });

    it('rejects changing exam type status', async () => {
      await request(app.getHttpServer())
        .patch(`${baseUrl}/${examTypeId}/status`)
        .set('Authorization', authorization)
        .send({ status: ExamTypeStatus.INACTIVE })
        .expect(403);

      expect(mockPrisma.examType.update).not.toHaveBeenCalled();
    });
  });

  function createPrismaError(code: string) {
    return new Prisma.PrismaClientKnownRequestError(
      `Mock Prisma error: ${code}`,
      {
        code,
        clientVersion: Prisma.prismaVersion.client,
      },
    );
  }

  describe('Admin requests', () => {
    let authorization: string;
    const examType = {
      id: examTypeId,
      code: 'TOEIC-LR',
      name: 'TOEIC Listening & Reading',
      status: ExamTypeStatus.ACTIVE,
    };

    beforeEach(async () => {
      authorization = `Bearer ${await loginAs(Role.ADMIN)}`;
    });

    describe('POST /api/v1/admin/exam-types', () => {
      it('normalizes the code and defaults to active before creation', async () => {
        mockPrisma.examType.create.mockResolvedValue(examType);

        await request(app.getHttpServer())
          .post(baseUrl)
          .set('Authorization', authorization)
          .send({ code: ' toeic-lr ', name: examType.name })
          .expect(201, examType);

        expect(mockPrisma.examType.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: {
              code: examType.code,
              name: examType.name,
              status: ExamTypeStatus.ACTIVE,
            },
          }),
        );
      });

      it('rejects invalid input before writing to Prisma', async () => {
        await request(app.getHttpServer())
          .post(baseUrl)
          .set('Authorization', authorization)
          .send({ code: 'TOEIC LR', name: examType.name })
          .expect(400);

        expect(mockPrisma.examType.create).not.toHaveBeenCalled();
      });

      it('returns 409 when the code already exists', async () => {
        mockPrisma.examType.create.mockRejectedValue(
          createPrismaError('P2002'),
        );

        const response = await request(app.getHttpServer())
          .post(baseUrl)
          .set('Authorization', authorization)
          .send({ code: examType.code, name: examType.name })
          .expect(409);

        expect(response.body).toMatchObject({
          statusCode: 409,
          message: 'Mã kỳ thi đã tồn tại.',
        });
      });
    });

    describe('GET /api/v1/admin/exam-types', () => {
      it('filters by status and code or name, and counts matches across pages', async () => {
        mockPrisma.examType.findMany.mockResolvedValue([examType]);
        mockPrisma.examType.count.mockResolvedValue(3);

        const response = await request(app.getHttpServer())
          .get(baseUrl)
          .set('Authorization', authorization)
          .query({
            search: ' listening ',
            status: 'active',
            page: '2',
            limit: '2',
          })
          .expect(200);

        expect(response.body).toEqual({
          data: [examType],
          meta: {
            page: 2,
            limit: 2,
            total: 3,
            totalPages: 2,
            hasNextPage: false,
            hasPreviousPage: true,
          },
        });

        const match = { contains: 'listening', mode: 'insensitive' };
        const where = {
          status: ExamTypeStatus.ACTIVE,
          OR: [{ code: match }, { name: match }],
        };
        expect(mockPrisma.examType.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where,
            skip: 2,
            take: 2,
            orderBy: [{ name: 'asc' }, { id: 'asc' }],
          }),
        );
        expect(mockPrisma.examType.count).toHaveBeenCalledWith({ where });
      });

      it('rejects a page size over 100 before querying exam types', async () => {
        await request(app.getHttpServer())
          .get(baseUrl)
          .set('Authorization', authorization)
          .query({ limit: 101 })
          .expect(400);

        expect(mockPrisma.examType.findMany).not.toHaveBeenCalled();
        expect(mockPrisma.examType.count).not.toHaveBeenCalled();
      });
    });

    describe('GET /api/v1/admin/exam-types/:id', () => {
      it('allows admins to view inactive exam types', async () => {
        const inactive = { ...examType, status: ExamTypeStatus.INACTIVE };
        mockPrisma.examType.findUnique.mockResolvedValue(inactive);

        await request(app.getHttpServer())
          .get(`${baseUrl}/${examTypeId}`)
          .set('Authorization', authorization)
          .expect(200, inactive);

        expect(mockPrisma.examType.findUnique).toHaveBeenCalledWith(
          expect.objectContaining({ where: { id: examTypeId } }),
        );
      });

      it('returns 404 for a missing exam type', async () => {
        mockPrisma.examType.findUnique.mockResolvedValue(null);

        const response = await request(app.getHttpServer())
          .get(`${baseUrl}/${examTypeId}`)
          .set('Authorization', authorization)
          .expect(404);

        expect(response.body.message).toBe('Không tìm thấy loại kỳ thi.');
      });
    });

    describe('PATCH /api/v1/admin/exam-types/:id', () => {
      const url = `${baseUrl}/${examTypeId}`;

      it('updates only the supplied name and trims whitespace', async () => {
        const name = 'TOEIC Listening and Reading';
        const updated = { ...examType, name };
        mockPrisma.examType.update.mockResolvedValue(updated);

        await request(app.getHttpServer())
          .patch(url)
          .set('Authorization', authorization)
          .send({ name: `  ${name}  ` })
          .expect(200, updated);

        expect(mockPrisma.examType.update).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id: examTypeId },
            data: { name },
          }),
        );
      });

      it('rejects an empty update', async () => {
        await request(app.getHttpServer())
          .patch(url)
          .set('Authorization', authorization)
          .send({})
          .expect(400);

        expect(mockPrisma.examType.update).not.toHaveBeenCalled();
      });

      it('rejects status changes even with a valid name', async () => {
        await request(app.getHttpServer())
          .patch(url)
          .set('Authorization', authorization)
          .send({ name: 'TOEIC', status: ExamTypeStatus.INACTIVE })
          .expect(400);

        expect(mockPrisma.examType.update).not.toHaveBeenCalled();
      });

      it('returns 409 when the normalized code is taken', async () => {
        mockPrisma.examType.update.mockRejectedValue(
          createPrismaError('P2002'),
        );

        const response = await request(app.getHttpServer())
          .patch(url)
          .set('Authorization', authorization)
          .send({ code: ' ielts ' })
          .expect(409);

        expect(mockPrisma.examType.update).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id: examTypeId },
            data: { code: 'IELTS' },
          }),
        );
        expect(response.body.message).toBe('Mã kỳ thi đã tồn tại.');
      });

      it('returns 404 when editing a missing exam type', async () => {
        mockPrisma.examType.update.mockRejectedValue(
          createPrismaError('P2025'),
        );

        const response = await request(app.getHttpServer())
          .patch(url)
          .set('Authorization', authorization)
          .send({ name: 'TOEIC' })
          .expect(404);

        expect(response.body.message).toBe('Không tìm thấy loại kỳ thi.');
      });
    });

    describe('PATCH /api/v1/admin/exam-types/:id/status', () => {
      const url = `${baseUrl}/${examTypeId}/status`;
      const status = ExamTypeStatus.INACTIVE;

      it('updates only the status of the selected exam type', async () => {
        const inactive = { ...examType, status };
        mockPrisma.examType.update.mockResolvedValue(inactive);

        await request(app.getHttpServer())
          .patch(url)
          .set('Authorization', authorization)
          .send({ status })
          .expect(200, inactive);

        expect(mockPrisma.examType.update).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id: examTypeId },
            data: { status },
          }),
        );
      });

      it('rejects an invalid status before writing to Prisma', async () => {
        await request(app.getHttpServer())
          .patch(url)
          .set('Authorization', authorization)
          .send({ status: 'invalid' })
          .expect(400);

        expect(mockPrisma.examType.update).not.toHaveBeenCalled();
      });

      it('returns 404 when changing the status of a missing exam type', async () => {
        mockPrisma.examType.update.mockRejectedValue(
          createPrismaError('P2025'),
        );

        const response = await request(app.getHttpServer())
          .patch(url)
          .set('Authorization', authorization)
          .send({ status })
          .expect(404);

        expect(response.body.message).toBe('Không tìm thấy loại kỳ thi.');
      });
    });
  });
});

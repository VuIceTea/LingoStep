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
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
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
        ? { id: user.id, status: user.status, password_hash: passwordHash }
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
});

import sharp from 'sharp';
import { ServiceUnavailableException } from '@nestjs/common';
import { MediaStorageService } from '../src/media/media-storage.service.js';
const storage = { putObject: vi.fn(), deleteObject: vi.fn() };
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

import { Role } from '../src/common/enums/role.enum.js';

import { PrismaService } from '../src/prisma/prisma.service.js';

describe('AdminMedia (e2e)', () => {
  let app: INestApplication<App>;
  let passwordHash: string;

  const password = randomUUID();
  const baseUrl = '/api/v1/admin/media/images';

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
    mediaAsset: { create: vi.fn() },
    $transaction: vi.fn(),
  };

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .overrideProvider(MediaStorageService)
      .useValue(storage)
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

  let png: Buffer;
  beforeAll(async () => {
    png = await sharp({
      create: { width: 2, height: 2, channels: 3, background: 'red' },
    })
      .png()
      .toBuffer();
  });
  function post() {
    return request(app.getHttpServer()).post(baseUrl);
  }
  async function upload() {
    return { req: post().auth(await loginAs(Role.ADMIN), { type: 'bearer' }) };
  }
  it('requires login', async () => {
    await post().expect(401);
  });
  it('blocks students', async () => {
    await post()
      .auth(await loginAs(Role.STUDENT), { type: 'bearer' })
      .expect(403);
  });
  it('requires a file', async () => {
    await (await upload()).req.expect(400);
  });
  it('rejects oversized uploads', async () => {
    await (
      await upload()
    ).req
      .attach('file', Buffer.alloc(5242882), 'big.png')
      .expect(413);
    expect(storage.putObject).not.toHaveBeenCalled();
  });
  it('rejects fake PNG', async () => {
    await (
      await upload()
    ).req
      .attach('file', Buffer.from('fake'), 'x.png')
      .expect(400);
    expect(storage.putObject).not.toHaveBeenCalled();
  });
  it('rejects MIME mismatch', async () => {
    await (await upload()).req.attach('file', png, 'x.jpg').expect(400);
  });
  it.each(['png', 'jpeg', 'webp'] as const)(
    'stores %s and returns JSON metadata',
    async (format) => {
      const id = randomUUID();
      mockPrisma.mediaAsset.create.mockImplementation(({ data }) => ({
        id,
        size_bytes: data.size_bytes,
      }));
      const res = await (
        await upload()
      ).req
        .attach(
          'file',
          await sharp(png).toFormat(format).toBuffer(),
          'x.' + format,
        )
        .expect(201);
      const [key, body, mime] = storage.putObject.mock.calls[0];
      expect(key).toMatch(/^images\/[a-f0-9-]{36}\.(png|jpg|webp)$/);
      expect(mime).toBe('image/' + format);
      expect(mockPrisma.mediaAsset.create.mock.calls[0][0].data).toEqual({
        object_key: key,
        kind: 'image',
        mime_type: mime,
        size_bytes: BigInt(body.length),
        status: 'ready',
        uploader_id: accounts[1].id,
      });
      expect(res.body).toEqual({ id, size_bytes: body.length });
    },
  );
  it('skips DB when storage fails', async () => {
    storage.putObject.mockRejectedValueOnce(new ServiceUnavailableException());
    await (await upload()).req.attach('file', png, 'x.png').expect(503);
    expect(mockPrisma.mediaAsset.create).not.toHaveBeenCalled();
  });
  it('cleans up the uploaded key on database failure', async () => {
    mockPrisma.mediaAsset.create.mockRejectedValueOnce(
      new ServiceUnavailableException(),
    );
    await (await upload()).req.attach('file', png, 'x.png').expect(503);
    expect(storage.deleteObject).toHaveBeenCalledWith(
      storage.putObject.mock.calls[0][0],
    );
  });
});

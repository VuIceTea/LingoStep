import {
  Output,
  BufferTarget,
  Mp4OutputFormat,
  EncodedVideoPacketSource,
  EncodedPacket,
} from 'mediabunny';
import { existsSync } from 'node:fs';
async function makeVideo() {
  const target = new BufferTarget(),
    output = new Output({ format: new Mp4OutputFormat(), target }),
    src = new EncodedVideoPacketSource('avc');
  output.addVideoTrack(src);
  await output.start();
  const data = Buffer.from(
    '000000016742c00ada7b011000000300100000030020f1226a0000000168ce0fc8000000016588843a2628000902e0',
    'hex',
  );
  await src.add(new EncodedPacket(data, 'key', 0, 1), {
    decoderConfig: { codec: 'avc1.42c00a', codedWidth: 16, codedHeight: 16 },
  });
  await output.finalize();
  if (!target.buffer) throw new Error('Missing test video');
  const body = Buffer.from(target.buffer);
  return body;
}
import sharp from 'sharp';
import { ServiceUnavailableException } from '@nestjs/common';
import { MediaStorageService } from '../src/media/media-storage.service.js';
const storage = {
  putVideo: vi.fn(),
  putObject: vi.fn(),
  deleteObject: vi.fn(),
};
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
  describe('POST audio', () => {
    const url = '/api/v1/admin/media/audio';
    function wav() {
      const b = Buffer.alloc(8044);
      b.write('RIFF');
      b.writeUInt32LE(b.length - 8, 4);
      b.write('WAVEfmt ', 8);
      b.writeUInt32LE(16, 16);
      b.writeUInt16LE(1, 20);
      b.writeUInt16LE(1, 22);
      b.writeUInt32LE(8000, 24);
      b.writeUInt32LE(8000, 28);
      b.writeUInt16LE(1, 32);
      b.writeUInt16LE(8, 34);
      b.write('data', 36);
      b.writeUInt32LE(8000, 40);
      return b;
    }
    function mp3() {
      const frame = Buffer.alloc(417);
      frame.set([255, 251, 144, 0]);
      return Buffer.concat(Array(40).fill(frame));
    }
    async function send(
      body?: Buffer,
      name = 'clip.wav',
      role: Role.ADMIN | Role.STUDENT = Role.ADMIN,
    ) {
      const req = request(app.getHttpServer())
        .post(url)
        .auth(await loginAs(role), { type: 'bearer' });
      if (body) req.attach('file', body, name);
      return req;
    }
    it('requires authentication', async () => {
      await request(app.getHttpServer()).post(url).expect(401);
    });
    it('requires admin', async () => {
      expect((await send(wav(), 'clip.wav', Role.STUDENT)).status).toBe(403);
    });
    it('requires a file', async () => {
      expect((await send()).status).toBe(400);
    });
    it.each([
      [wav(), 'clip.mp3'],
      [wav().subarray(0, 50), 'clip.wav'],
      [Buffer.from('ID3fake'), 'clip.mp3'],
    ] as const)('rejects invalid audio %#', async (body, name) => {
      expect((await send(body, name)).status).toBe(400);
      expect(storage.putObject).not.toHaveBeenCalled();
    });
    it.each([
      [wav(), 'wav', 'audio/wav', 1000],
      [mp3(), 'mp3', 'audio/mpeg', 1045],
    ] as const)(
      'stores audio and duration %#',
      async (body, ext, mime, duration) => {
        const id = randomUUID();
        mockPrisma.mediaAsset.create.mockImplementation(({ data }) => ({
          id,
          size_bytes: data.size_bytes,
          duration_ms: data.duration_ms,
        }));
        const result = await send(body, 'clip.' + ext);
        expect(result.status).toBe(201);
        expect(result.body).toEqual({
          id,
          size_bytes: body.length,
          duration_ms: duration,
        });
        const key = storage.putObject.mock.calls[0][0];
        expect(key).toMatch(/^audio\/[a-f0-9-]{36}\.(mp3|wav)$/);
        expect(key.endsWith('.' + ext)).toBe(true);
        expect(storage.putObject).toHaveBeenCalledWith(key, body, mime);
        expect(mockPrisma.mediaAsset.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: {
              object_key: key,
              uploader_id: accounts[1].id,
              kind: 'audio',
              mime_type: mime,
              status: 'ready',
              duration_ms: duration,
              size_bytes: BigInt(body.length),
            },
            select: expect.objectContaining({ duration_ms: true }),
          }),
        );
      },
    );
    it('removes audio if persistence fails', async () => {
      mockPrisma.mediaAsset.create.mockRejectedValueOnce(
        new ServiceUnavailableException(),
      );
      expect((await send(wav())).status).toBe(503);
      expect(storage.deleteObject).toHaveBeenCalledWith(
        storage.putObject.mock.calls[0][0],
      );
    });
  });
  describe('POST videos', () => {
    const url = '/api/v1/admin/media/videos';
    async function send(
      body?: Buffer,
      name = 'clip.mp4',
      role: Role.ADMIN | Role.STUDENT = Role.ADMIN,
    ) {
      const req = request(app.getHttpServer())
        .post(url)
        .auth(await loginAs(role), { type: 'bearer' });
      if (body) req.attach('file', body, name);
      return req;
    }
    it('requires authentication', async () => {
      await request(app.getHttpServer()).post(url).expect(401);
    });
    it('blocks students', async () => {
      expect(
        (await send(await makeVideo(), 'clip.mp4', Role.STUDENT)).status,
      ).toBe(403);
    });
    it('requires a file', async () => {
      expect((await send()).status).toBe(400);
    });
    it('rejects fake MP4', async () => {
      expect((await send(Buffer.from('fake'))).status).toBe(400);
      expect(storage.putVideo).not.toHaveBeenCalled();
    });
    it('rejects mismatched MIME', async () => {
      expect((await send(await makeVideo(), 'clip.png')).status).toBe(400);
    });
    it('persists duration and removes temporary file', async () => {
      const body = await makeVideo();
      storage.putVideo.mockImplementation(
        async (_key: string, path: string) => {
          expect(existsSync(path)).toBe(true);
        },
      );
      mockPrisma.mediaAsset.create.mockImplementation(({ data }) => ({
        size_bytes: data.size_bytes,
        duration_ms: data.duration_ms,
      }));
      const res = await send(body);
      expect(res.status).toBe(201);
      const [key, path, size] = storage.putVideo.mock.calls[0];
      expect(size).toBe(body.length);
      expect(existsSync(path)).toBe(false);
      expect(key).toMatch(/^videos\/[a-f0-9-]{36}\.mp4$/);
      expect(mockPrisma.mediaAsset.create.mock.calls[0][0].data).toEqual({
        kind: 'video',
        mime_type: 'video/mp4',
        duration_ms: 1000,
        size_bytes: BigInt(body.length),
        uploader_id: accounts[1].id,
        status: 'ready',
        object_key: key,
      });
      expect(res.body).toEqual({ size_bytes: body.length, duration_ms: 1000 });
    });
    it('cleans up after storage errors', async () => {
      storage.putVideo.mockRejectedValueOnce(new ServiceUnavailableException());
      expect((await send(await makeVideo())).status).toBe(503);
      expect(existsSync(storage.putVideo.mock.calls[0][1])).toBe(false);
      expect(mockPrisma.mediaAsset.create).not.toHaveBeenCalled();
    });
    it('deletes remote and temporary video on database error', async () => {
      mockPrisma.mediaAsset.create.mockRejectedValueOnce(
        new ServiceUnavailableException(),
      );
      expect((await send(await makeVideo())).status).toBe(503);
      const [key, path] = storage.putVideo.mock.calls[0];
      expect(storage.deleteObject).toHaveBeenCalledWith(key);
      expect(existsSync(path)).toBe(false);
    });
  });
  describe('shared upload policy', () => {
    it('rejects extra form fields', async () => {
      await (
        await upload()
      ).req
        .field('uploader_id', randomUUID())
        .attach('file', png, 'a.png')
        .expect(400);
      expect(storage.putObject).not.toHaveBeenCalled();
    });
    it('rejects multiple files', async () => {
      await (
        await upload()
      ).req
        .attach('file', png, 'a.png')
        .attach('file', png, 'b.png')
        .expect(400);
      expect(storage.putObject).not.toHaveBeenCalled();
    });
    it('rejects an unsupported declared type', async () => {
      const res = await (
        await upload()
      ).req
        .attach('file', png, 'a.txt')
        .expect(400);
      expect(res.body.message).toBe('Loại tệp không được hỗ trợ.');
    });
    it('shares capacity across routes and releases slots after completion', async () => {
      const token = await loginAs(Role.ADMIN);
      const send = (route: string) =>
        request(app.getHttpServer())
          .post('/api/v1/admin/media/' + route)
          .auth(token, { type: 'bearer' });
      let release!: () => void;
      const wait = new Promise<void>((resolve) => {
        release = resolve;
      });
      storage.putObject.mockImplementation(() => wait);
      mockPrisma.mediaAsset.create.mockResolvedValue({ size_bytes: 1n });
      const pending = Promise.all(
        ['a', 'b'].map((name) =>
          send('images')
            .attach('file', png, name + '.png')
            .expect(201),
        ),
      );
      try {
        await vi.waitFor(
          () => expect(storage.putObject).toHaveBeenCalledTimes(2),
          { timeout: 3000 },
        );
        await send('videos').expect(429);
        await send('audio').expect(429);
      } finally {
        release();
        await pending;
      }
      await send('images').attach('file', png, 'c.png').expect(201);
    });
  });
});

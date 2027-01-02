import { httpFixture, securityFixture } from './fixtures.js';
import { Readable } from 'node:stream';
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
  readPrivate: vi.fn(),
  signReadUrl: vi.fn(),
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

  const mediaAsset = {
    create: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    findUnique: vi.fn(),
    delete: vi.fn(),
  };
  const tx = {
    loginLock: securityFixture().loginLock,
    mediaAsset,
    $queryRaw: vi.fn(),
    session: { upsert: vi.fn() },
    refreshToken: { create: vi.fn() },
  };

  const mockPrisma = {
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
    },
    mediaAsset,
    $transaction: vi.fn(),
  };

  beforeAll(async () => {
    const moduleFixture = await httpFixture(Test.createTestingModule({
      imports: [AppModule],
    }))
      .overrideProvider(PrismaService)
      .useValue(Object.assign(mockPrisma, securityFixture(), { permissionRevision: { findFirst: async () => null } }))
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
  it('restricts course cover uploads to admins and stores a WebP', async () => {
    const uploadCover = () =>
      request(app.getHttpServer()).post('/api/v1/admin/media/course-covers');
    await uploadCover()
      .auth(await loginAs(Role.STUDENT), { type: 'bearer' })
      .expect(403);
    const res = await uploadCover()
      .auth(await loginAs(Role.ADMIN), { type: 'bearer' })
      .attach('file', png, 'cover.png')
      .expect(201);
    expect(res.body.cover).toMatch(/^cover-[a-f0-9-]{36}$/);
    expect(storage.putObject).toHaveBeenCalledWith(
      'course-covers/' + res.body.cover + '.webp',
      expect.any(Buffer),
      'image/webp',
    );
  });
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
        filename: 'x.' + format,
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
              filename: 'clip.' + ext,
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
        filename: 'clip.mp4',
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
  describe('media library', () => {
    const base = '/api/v1/admin/media',
      id = randomUUID(),
      path = base + '/' + id;
    const usage = {
      documents: 0,
      lessons: 0,
      questionGroups: 0,
      questions: 0,
      attemptAnswers: 0,
    };
    const row = {
      id,
      object_key: 'audio/clip.mp3',
      size_bytes: 123n,
      status: 'ready',
    };
    const admin = async () => loginAs(Role.ADMIN);
    const db = mockPrisma.mediaAsset;
    const http = () => request(app.getHttpServer());
    beforeEach(() => {
      tx.$queryRaw.mockResolvedValue([{ id }]);
      db.findUnique.mockResolvedValue({ ...row, _count: usage });
    });
    it('denies anonymous and student requests', async () => {
      const token = await loginAs(Role.STUDENT);
      for (const url of [
        base,
        path,
        path + '/preview',
        path + '/download',
        path + '/references',
      ]) {
        await http().get(url).expect(401);
        await http().get(url).auth(token, { type: 'bearer' }).expect(403);
      }
      await http().delete(path).expect(401);
      await http().delete(path).auth(token, { type: 'bearer' }).expect(403);
      expect(storage.deleteObject).not.toHaveBeenCalled();
    });
    it('streams a document under its original Vietnamese name', async () => {
      db.findUnique.mockResolvedValue({
        filename: 'Bài tập.pdf',
        object_key: 'documents/demo',
      });
      const pdf = Buffer.from('%PDF-1.4\n%%EOF');
      storage.readPrivate.mockResolvedValue(Readable.from([pdf]));
      const result = await http()
        .get(path + '/download')
        .auth(await admin(), { type: 'bearer' })
        .expect(200);
      expect(result.headers['content-disposition']).toContain(
        encodeURIComponent('Bài tập.pdf'),
      );
      expect(result.body).toEqual(pdf);
    });
    it('registers uploaded documents for reuse', async () => {
      const pdf = Buffer.from('%PDF-1.4\n%%EOF');
      db.create.mockResolvedValue({ id, size_bytes: BigInt(pdf.length) });
      await http()
        .post(base + '/documents')
        .auth(await admin(), { type: 'bearer' })
        .attach('file', pdf, 'sample.pdf')
        .expect(201);
      expect(db.create.mock.calls[0][0].data).toMatchObject({
        kind: 'document',
        filename: 'sample.pdf',
      });
    });
    it('attaches a shared document without uploading it again', async () => {
      const token = await admin(),
        lessonId = randomUUID(),
        courseId = randomUUID(),
        createMany = vi.fn();
      mockPrisma.$transaction.mockImplementationOnce((fn) =>
        fn({
          lesson: {
            findUnique: async () => ({
              id: lessonId,
              media_id: null,
              documents: [],
            }),
            update: vi.fn(),
          },
          mediaAsset: {
            findMany: async () => [
              {
                id,
                kind: 'document',
                object_key: 'documents/demo',
                filename: 'demo.pdf',
                size_bytes: 123n,
              },
            ],
          },
          lessonDocument: { createMany },
        }),
      );
      await http()
        .post(base + '/reuse')
        .auth(token, { type: 'bearer' })
        .send({ courseId, lessonId, previous: null, ids: [id] })
        .expect(201);
      expect(createMany).toHaveBeenCalledWith({
        data: [
          {
            lesson_id: lessonId,
            object_key: 'documents/demo',
            name: 'demo.pdf',
            size: 123,
          },
        ],
      });
      expect(storage.putObject).not.toHaveBeenCalled();
    });
    it('filters and paginates with matching counts', async () => {
      db.findMany.mockResolvedValue([row]);
      db.count.mockResolvedValue(3);
      const res = await http()
        .get(base)
        .query({
          kind: 'audio',
          page: 2,
          limit: 2,
          search: ' clip ',
          status: 'ready',
        })
        .auth(await admin(), { type: 'bearer' })
        .expect(200);
      expect(res.body.data[0].size_bytes).toBe(123);
      expect(res.body.meta).toEqual({
        page: 2,
        limit: 2,
        total: 3,
        totalPages: 2,
        hasPreviousPage: true,
        hasNextPage: false,
      });
      const args = db.findMany.mock.calls[0][0];
      expect(args).toMatchObject({
        skip: 2,
        take: 2,
        where: {
          kind: 'audio',
          status: 'ready',
          OR: [
            { filename: { contains: 'clip' } },
            { object_key: { contains: 'clip' } },
            { mime_type: { contains: 'clip' } },
          ],
        },
      });
      expect(db.count).toHaveBeenCalledWith({ where: args.where });
    });
    it('validates filters and IDs', async () => {
      const token = await admin();
      for (const suffix of [
        '?limit=101',
        '?page=0',
        '?kind=bad',
        '?unknown=x',
        '/bad',
      ])
        await http()
          .get(base + suffix)
          .auth(token, { type: 'bearer' })
          .expect(400);
    });
    it('returns reference counts and JSON size', async () => {
      const res = await http()
        .get(path)
        .auth(await admin(), { type: 'bearer' })
        .expect(200);
      expect(res.body).toEqual({ ...row, size_bytes: 123, usage });
    });
    it('previews only ready media', async () => {
      const token = await admin();
      storage.signReadUrl.mockResolvedValue({
        url: 'https://example.com/test',
        expires_in: 900,
      });
      await http()
        .get(path + '/preview')
        .auth(token, { type: 'bearer' })
        .expect('Cache-Control', 'private, no-store')
        .expect(200);
      expect(storage.signReadUrl).toHaveBeenCalledWith(row.object_key);
      db.findUnique.mockResolvedValue({ status: 'pending' });
      await http()
        .get(path + '/preview')
        .auth(token, { type: 'bearer' })
        .expect(409);
      expect(storage.signReadUrl).toHaveBeenCalledTimes(1);
    });
    it('handles missing media', async () => {
      const token = await admin();
      db.findUnique.mockResolvedValue(null);
      tx.$queryRaw.mockResolvedValue([]);
      for (const url of [path, path + '/preview'])
        await http().get(url).auth(token, { type: 'bearer' }).expect(404);
      await http().delete(path).auth(token, { type: 'bearer' }).expect(404);
      expect(storage.deleteObject).not.toHaveBeenCalled();
    });
    it.each(Object.keys(usage))(
      'blocks references from %s',
      async (relation) => {
        db.findUnique.mockResolvedValue({
          ...row,
          _count: { ...usage, [relation]: 1 },
        });
        await http()
          .delete(path)
          .auth(await admin(), { type: 'bearer' })
          .expect(409);
        expect(db.delete).not.toHaveBeenCalled();
        expect(storage.deleteObject).not.toHaveBeenCalled();
      },
    );
    it('locks before checking and deletes only the stored key', async () => {
      await http()
        .delete(path)
        .auth(await admin(), { type: 'bearer' })
        .expect(204);
      expect(tx.$queryRaw).toHaveBeenCalledBefore(db.findUnique);
      expect(db.delete).toHaveBeenCalledWith({ where: { id } });
      expect(storage.deleteObject).toHaveBeenCalledWith(row.object_key);
    });
    it('fails the transaction if storage is unavailable', async () => {
      storage.deleteObject.mockRejectedValue(new Error('offline'));
      await http()
        .delete(path)
        .auth(await admin(), { type: 'bearer' })
        .expect(503);
    });
  });
});

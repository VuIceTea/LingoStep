import { createServer } from 'node:http';
import { once } from 'node:events';
import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { mediaConfig } from './media.config.js';
import { MediaStorageService } from './media-storage.service.js';

const base = {
  MEDIA_ENABLED: 'true',
  MEDIA_BUCKET: 'lingostep-media',
  MEDIA_REGION: 'us-east-1',
};
const keys = {
  MEDIA_ACCESS_KEY_ID: 'test-id',
  MEDIA_SECRET_ACCESS_KEY: 'test-secret',
};
afterEach(() => vi.unstubAllEnvs());
it('allows startup without media credentials', async () => {
  vi.stubEnv('MEDIA_ENABLED', 'false');
  const storage = new MediaStorageService();
  await expect(storage.checkBucket()).rejects.toBeInstanceOf(
    ServiceUnavailableException,
  );
  storage.onModuleDestroy();
});
it('allows AWS role credentials', () => {
  expect(mediaConfig(base)?.options.credentials).toBeUndefined();
});
it('supports a custom HTTPS endpoint with region auto', () => {
  const endpoint = 'https://bucket.example.com';
  expect(
    mediaConfig({
      ...base,
      ...keys,
      MEDIA_REGION: 'auto',
      MEDIA_ENDPOINT: endpoint,
    })?.options,
  ).toMatchObject({ region: 'auto', endpoint, forcePathStyle: false });
});
it.each([
  { MEDIA_BUCKET: '' },
  { MEDIA_REGION: '' },
  { MEDIA_ENABLED: 'yes' },
  { MEDIA_ENDPOINT: 'http://remote.example.com', ...keys },
  { MEDIA_ACCESS_KEY_ID: 'partial' },
  { MEDIA_ENDPOINT: 'https://example.com' },
  { MEDIA_FORCE_PATH_STYLE: 'yes' },
])('rejects invalid config %j', (fields) => {
  expect(() => mediaConfig({ ...base, ...fields })).toThrow();
});
it('sends a signed HEAD request to a local path-style bucket', async () => {
  const server = createServer((req, res) => {
    res.writeHead(
      req.method === 'HEAD' &&
        req.url?.split('?')[0] === '/lingostep-media/' &&
        req.headers.authorization?.includes('Credential=test-id/')
        ? 200
        : 403,
    );
    res.end();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    if (!address || typeof address === 'string')
      throw new Error('Missing local port');
    for (const [k, v] of Object.entries({
      ...base,
      ...keys,
      MEDIA_ENDPOINT: 'http://127.0.0.1:' + address.port,
      MEDIA_FORCE_PATH_STYLE: 'true',
    }))
      vi.stubEnv(k, v);
    const storage = new MediaStorageService();
    try {
      await storage.checkBucket();
    } finally {
      storage.onModuleDestroy();
    }
  } finally {
    server.close();
  }
});

describe('media startup', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each(['disabled', 'ready', 'offline'])(
    'handles %s storage',
    async (state) => {
      for (const [key, value] of Object.entries({ ...base, ...keys }))
        vi.stubEnv(key, value);
      if (state === 'disabled') vi.stubEnv('MEDIA_ENABLED', 'false');

      const storage = new MediaStorageService();
      const check = vi
        .spyOn(storage, 'checkBucket')
        .mockResolvedValue(undefined);
      if (state === 'offline')
        check.mockRejectedValue(new ServiceUnavailableException());
      const log = vi
        .spyOn(Logger.prototype, 'log')
        .mockImplementation(() => {});
      const warn = vi
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => {});
      try {
        await storage.onApplicationBootstrap();
        expect(check).toHaveBeenCalledTimes(state === 'disabled' ? 0 : 1);
        expect(log).toHaveBeenCalledTimes(state === 'ready' ? 1 : 0);
        expect(warn).toHaveBeenCalledTimes(state === 'offline' ? 1 : 0);
      } finally {
        storage.onModuleDestroy();
      }
    },
  );
});

import { expect, it, vi } from 'vitest';
import { MonitorService, reason } from './monitor.service.js';
import { MonitorController } from './monitor.controller.js';
import { intervalQuery, acknowledge } from './dto/monitor.dto.js';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
vi.mock('node:os', async (orig) => ({
  ...(await orig<typeof import('node:os')>()),
  homedir: () => process.env.MONITOR_TMP!,
}));
it('checks thresholds and failed probes', () => {
  expect(reason('disk', 84.9)).toBe('');
  expect(reason('disk', 85)).toBeTruthy();
  expect(reason('media', null)).toBeTruthy();
  expect(reason('api', 500)).toBeTruthy();
  expect(reason('db', 299)).toBe('');
});
it('rejects invalid windows and acknowledgements', () => {
  expect(intervalQuery.safeParse({ range: '0' }).success).toBe(false);
  expect(acknowledge.safeParse({ id: -1 }).success).toBe(false);
});
it('pushes invalidations, deduplicates, acknowledges and resolves incidents', async () => {
  const root = await mkdtemp(join(tmpdir(), 'monitor-'));
  vi.stubEnv('MONITOR_TMP', root);
  vi.stubEnv('DATABASE_URL', 'postgresql://localhost/test');
  const service = new MonitorService({} as never, {} as never);
  service.onModuleInit();
  const listener = vi.fn(),
    sub = new MonitorController(service).events().subscribe(listener);
  try {
    const s = {
      at: Date.now() - 1000,
      api: 35,
      db: 20,
      media: null,
      disk: 60,
      total: 100,
      free: 40,
      connections: 1,
      limit: 10,
      dbSize: 10,
    };
    service.record(s);
    service.record({ ...s, at: s.at + 100 });
    const result = service.list(1);
    expect(result.events).toHaveLength(1);
    expect(result.events[0].ended).toBeNull();
    service.ack(result.events[0].id);
    expect(service.list(24).events[0].seen).toBeTruthy();
    service.record({ ...s, at: s.at + 200, media: 42 });
    expect(service.list(168).events[0].ended).toBe(s.at + 200);
    expect(listener).toHaveBeenCalledTimes(5);
    expect(service.list(24).latest?.media).toBe(42);
  } finally {
    sub.unsubscribe();
    await service.onModuleDestroy();
    vi.unstubAllEnvs();
    await rm(root, { recursive: true, force: true });
  }
});

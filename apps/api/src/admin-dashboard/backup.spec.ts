import { it, expect, vi } from 'vitest';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { due, BackupService } from './backup.service.js';
import { command, plan } from './dto/backup.dto.js';
vi.mock('node:os', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:os')>()),
  homedir: () => process.env.BACKUP_DIRECTORY!,
}));
const schedule = plan.parse({
  scope: 'db',
  frequency: 'day',
  enabled: true,
  hour: '02:00',
  keep: 14,
});
it('checks Vietnam local days, Mondays, first days and disabled schedules', () => {
  const mon = Date.parse('2027-01-03T19:00:00Z');
  expect(due(schedule, mon, 0)).toBe('2027-01-04');
  expect(due(schedule, mon - 1, 0)).toBeNull();
  expect(due({ ...schedule, enabled: false }, mon, 0)).toBeNull();
  expect(due(schedule, mon, mon)).toBeNull();
  expect(due({ ...schedule, frequency: 'week' }, mon, 0)).toBeTruthy();
  expect(due({ ...schedule, frequency: 'week' }, mon + 86400000, 0)).toBeNull();
  expect(
    due({ ...schedule, frequency: 'month' }, mon - 3 * 86400000, 0),
  ).toBeTruthy();
  expect(due({ ...schedule, frequency: 'month' }, mon, 0)).toBeNull();
});
it('rejects paths and invalid times', () => {
  expect(
    command.safeParse({ action: 'restore', id: '../test', confirm: 'ok' })
      .success,
  ).toBe(false);
  expect(plan.safeParse({ ...schedule, hour: '25:30' }).success).toBe(false);
});
it('round trips media, prevents overlapping writes, checks confirmation and detects corruption', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ls31-'));
  let body = '';
  const server = createServer(async (req, res) => {
    if (req.method === 'PUT') {
      for await (const chunk of req) body += chunk.toString();
      res.end();
      return;
    }
    if (req.url?.includes('list-type'))
      res.end(
        '<ListBucketResult><IsTruncated>false</IsTruncated><Contents><Key>demo.txt</Key></Contents></ListBucketResult>',
      );
    else res.end('media-demo-31');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw Error();
  for (const [key, value] of Object.entries({
    BACKUP_DIRECTORY: root,
    DATABASE_URL: 'postgresql://localhost/mock',
    MEDIA_ENABLED: 'true',
    MEDIA_BUCKET: 'sample',
    MEDIA_REGION: 'us-east-1',
    MEDIA_ACCESS_KEY_ID: 'test',
    MEDIA_SECRET_ACCESS_KEY: 'test',
    MEDIA_FORCE_PATH_STYLE: 'true',
    MEDIA_ENDPOINT: 'http://127.0.0.1:' + addr.port,
  }))
    vi.stubEnv(key, value);
  const svc = new BackupService();
  try {
    const { capture, recover } = await import('./backup-files.js');
    svc.onModuleInit();
    const job = svc.execute({ action: 'backup', scope: 'media' }, 'Test')
      .rows[0];
    expect(() =>
      svc.execute({ action: 'backup', scope: 'media' }, 'Test'),
    ).toThrow();
    await vi.waitFor(() => expect(svc.list().rows[0].state).toBe('done'), {
      timeout: 5000,
    });
    expect(() =>
      svc.execute({ action: 'restore', id: job.id, confirm: 'BAD' }, 'Test'),
    ).toThrow();
    svc.execute({ action: 'restore', id: job.id, confirm: job.code }, 'Test');
    await vi.waitFor(
      () => expect(svc.list().rows.every((r) => r.state === 'done')).toBe(true),
      { timeout: 5000 },
    );
    expect(body).toContain('media-demo-31');
    const dir = join(root, 'copy');
    await capture(dir, 'media');
    await writeFile(join(dir, '0'), 'corrupt');
    await expect(recover(dir, 'media')).rejects.toThrow('hash');
  } finally {
    await svc.onModuleDestroy();
    server.close();
    vi.unstubAllEnvs();
    await rm(root, { recursive: true, force: true });
  }
}, 15000);

it('persists schedule and starts a due backup once across restarts', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ls31-clock-'));
  vi.stubEnv('BACKUP_DIRECTORY', root);
  vi.stubEnv('DATABASE_URL', 'postgresql://localhost/mock');
  const files = await import('./backup-files.js');
  const dump = vi.spyOn(files, 'capture').mockResolvedValue(20);
  const clock = vi
    .spyOn(Date, 'now')
    .mockReturnValue(Date.parse('2027-02-01T01:59:00+07:00'));
  try {
    for (let i = 0; i < 3; i++) {
      const svc = new BackupService();
      svc.onModuleInit();
      try {
        if (!i) svc.execute({ action: 'schedule', plan: schedule }, 'Admin');
        expect(svc.list().plan).toEqual(schedule);
        expect(svc.list().rows).toHaveLength(i ? 1 : 0);
      } finally {
        await svc.onModuleDestroy();
      }
      clock.mockReturnValue(Date.parse('2027-02-01T02:00:00+07:00'));
    }
    expect(dump).toHaveBeenCalledTimes(1);
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    await rm(root, { recursive: true, force: true });
  }
});

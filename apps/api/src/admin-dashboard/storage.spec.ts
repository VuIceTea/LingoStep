import { it, expect, vi } from 'vitest';
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { driveInput } from './dto/storage.dto.js';
import { BackupService } from './backup.service.js';
import { folderBytes } from './storage.service.js';
import * as files from './backup-files.js';
it('accepts drive identifiers only', () => {
  expect(driveInput.safeParse({ drive: 'E:' }).success).toBe(true);
  for (const drive of ['E:/temp', '../', '\\server', 'D:abc'])
    expect(driveInput.safeParse({ drive }).success).toBe(false);
});
it('keeps historic backups restorable and routes new files after restart', async () => {
  const root = await mkdtemp(join(tmpdir(), 'storage33-'));
  vi.stubEnv('BACKUP_DIRECTORY', root);
  vi.stubEnv('DATABASE_URL', 'postgresql://localhost/storage_test');
  const capture = vi.spyOn(files, 'capture').mockImplementation(async (dir) => {
    await mkdir(dir);
    await writeFile(join(dir, 'data'), '123');
    return 3;
  });
  const recover = vi.spyOn(files, 'recover').mockResolvedValue();
  let svc = new BackupService();
  try {
    svc.onModuleInit();
    const first = svc.directory(),
      second = join(root, 'other');
    await mkdir(second);
    const old = svc.execute({ action: 'backup', scope: 'db' }, 'Admin').rows[0];
    expect(() => svc.selectDirectory(second)).toThrow();
    await svc.onModuleDestroy();
    svc = new BackupService();
    svc.onModuleInit();
    svc.selectDirectory(second);
    await svc.onModuleDestroy();
    svc = new BackupService();
    svc.onModuleInit();
    expect(svc.directory()).toBe(second);
    expect(svc.directory(old.id)).toBe(first);
    const latest = svc.execute({ action: 'backup', scope: 'db' }, 'Admin')
      .rows[0];
    await vi.waitFor(() =>
      expect(svc.list().rows.every((r) => r.state === 'done')).toBe(true),
    );
    expect(capture).toHaveBeenCalledWith(join(second, latest.id), 'db');
    expect(await folderBytes(second)).toBe(3);
    svc.execute({ action: 'restore', id: old.id, confirm: old.code }, 'Admin');
    await vi.waitFor(() =>
      expect(recover).toHaveBeenCalledWith(join(first, old.id), 'db'),
    );
  } finally {
    await svc.onModuleDestroy();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    await rm(root, { recursive: true, force: true });
  }
});

import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join, parse } from 'node:path';
import { homedir } from 'node:os';
import {
  readdir,
  statfs,
  lstat,
  mkdir,
  realpath,
  open,
  unlink,
} from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { BackupService } from './backup.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MediaStorageService } from '../media/media-storage.service.js';
export async function folderBytes(path: string): Promise<number> {
  let total = 0;
  for (const e of await readdir(path, { withFileTypes: true }).catch(
    (e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return [];
      throw e;
    },
  )) {
    const file = join(path, e.name);
    if (e.isDirectory()) total += await folderBytes(file);
    else if (e.isFile()) total += (await lstat(file)).size;
  }
  return total;
}
async function drives() {
  if (process.platform !== 'win32') return ['/'];
  const { stdout } = await promisify(execFile)(
    join(
      process.env.SystemRoot || 'C:/Windows',
      'System32/WindowsPowerShell/v1.0/powershell.exe',
    ),
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      "[IO.DriveInfo]::GetDrives() | Where-Object { $_.DriveType -eq 'Fixed' -and $_.IsReady } | ForEach-Object { $_.Name }",
    ],
    { windowsHide: true, timeout: 8000 },
  );
  return stdout
    .trim()
    .split(/\s+/)
    .filter((v) => /^[A-Z]:.$/.test(v));
}
export const driveOf = (p: string) => parse(p).root.replace('\\', '');
@Injectable()
export class StorageService {
  constructor(
    private backup: BackupService,
    private prisma: PrismaService,
    private media: MediaStorageService,
  ) {}
  private cache?: { until: number; value: ReturnType<StorageService['scan']> };
  async select(drive: string) {
    const root = (await drives()).find((d) => driveOf(d) === drive);
    if (!root) throw new BadRequestException('Ổ đĩa không khả dụng.');
    const dir = this.backup.target(root);
    try {
      await mkdir(dir, { recursive: true, mode: 0o700 });
      if ((await realpath(dir)).toLowerCase() !== dir.toLowerCase())
        throw Error();
      const file = join(dir, '.probe-' + randomUUID());
      const handle = await open(file, 'wx', 0o600);
      await handle.close();
      await unlink(file);
    } catch {
      throw new ServiceUnavailableException('Không thể ghi vào ổ đã chọn.');
    }
    this.backup.selectDirectory(dir);
    this.cache = undefined;
    return { drive };
  }
  read() {
    if (!this.cache || this.cache.until < Date.now()) {
      const value = this.scan();
      this.cache = { until: Date.now() + 30000, value };
      value.catch(() => {
        if (this.cache?.value === value) this.cache = undefined;
      });
    }
    return this.cache.value;
  }
  private async scan() {
    const home = join(homedir(), '.lingostep'),
      paths = this.backup.directories();
    const [volumes, db, media, chat, monitor, backups] = await Promise.all([
      drives(),
      this.prisma.$queryRaw<
        { size: bigint }[]
      >`SELECT pg_database_size(current_database()) AS size`
        .then((r) => Number(r[0].size))
        .catch(() => null),
      this.media.bucketBytes().catch(() => null),
      folderBytes(join(home, 'chat')).catch(() => null),
      folderBytes(join(home, 'monitor')).catch(() => null),
      Promise.all(
        paths.map(async (p) => ({
          drive: driveOf(p),
          bytes: await folderBytes(p).catch(() => null),
        })),
      ),
    ]);
    const disks = await Promise.all(
      volumes.map(async (root) => {
        const drive = driveOf(root),
          s = await statfs(root).catch(() => null),
          parts = backups.filter((x) => x.drive === drive).map((x) => x.bytes);
        if (drive === driveOf(home)) parts.push(chat, monitor);
        return {
          drive,
          total: s ? s.blocks * s.bsize : null,
          free: s ? s.bavail * s.bsize : null,
          local: parts.some((x) => x === null)
            ? null
            : parts.reduce<number>((a, b) => a + (b ?? 0), 0),
        };
      }),
    );
    return {
      disks,
      selected: driveOf(this.backup.directory()),
      usage: {
        db,
        media,
        chat,
        monitor,
        backups: backups.some(
          (b) => b.bytes === null || !disks.some((d) => d.drive === b.drive),
        )
          ? null
          : backups.reduce((n, b) => n + (b.bytes ?? 0), 0),
      },
    };
  }
}

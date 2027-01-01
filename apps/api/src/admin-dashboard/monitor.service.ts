import {overview39,securityQuery} from './security-overview.js';
import { BackupService } from './backup.service.js';
import { Injectable, Logger } from '@nestjs/common';
import { Subject } from 'rxjs';
import { DatabaseSync } from 'node:sqlite';
import { statfs } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { MediaStorageService } from '../media/media-storage.service.js';
import type { Sample, Incident } from './dto/monitor.dto.js';
import { Mailer } from '@nestjs/mail';
import { securityEvents } from '../auth/security-policy.controller.js';
import { defaults, MonitorAlerts } from './monitor-alerts.js';
export const thresholds = defaults;
export function reason(
  key: keyof typeof thresholds,
  v: number | null,
  limits = defaults,
) {
  if (v === null)
    return key === 'disk'
      ? 'Không đọc được ổ lưu trữ'
      : key === 'media'
        ? 'Không kết nối được hoặc kho chưa bật'
        : 'Không phản hồi';
  if (v < limits[key]) return '';
  return key === 'disk'
    ? 'Đã dùng từ ' + limits.disk + '% dung lượng'
    : 'Độ trễ từ ' + limits[key] + ' ms';
}
@Injectable()
export class MonitorService {
  constructor(
    private prisma: PrismaService,
    private media: MediaStorageService,
    private backup?: BackupService,
    private mailer?: Mailer,
  ) {}
  alerts!: MonitorAlerts;
  readonly changes = new Subject<void>();
  private db!: DatabaseSync;
  private timer?: NodeJS.Timeout;
  private active?: Promise<void>;
  private last = 0;
  private root = '';
  security(q:ReturnType<typeof securityQuery.parse>){return overview39(this.prisma,this.db,q)}
  onModuleInit() {
    const u = new URL(process.env.DATABASE_URL!);
    this.root =
      process.env.BACKUP_DIRECTORY || join(homedir(), '.lingostep', 'backups');
    const folder = join(homedir(), '.lingostep', 'monitor');
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(
      join(
        folder,
        createHash('sha256')
          .update(u.host + u.pathname)
          .digest('hex')
          .slice(0, 16) + '.sqlite',
      ),
    );
    this.db.exec(`PRAGMA busy_timeout=2000;
CREATE TABLE IF NOT EXISTS samples(at INTEGER PRIMARY KEY,api INTEGER,db INTEGER,media INTEGER,disk REAL,total INTEGER,free INTEGER,connections INTEGER,lim INTEGER,dbSize INTEGER);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,metric TEXT,started INTEGER,ended INTEGER,seen INTEGER,reason TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS opened ON events(metric) WHERE ended IS NULL;`);
    this.alerts = new MonitorAlerts(this.db, this.prisma, this.mailer);
    securityEvents.on('notice',this.alerts.security);
    this.timer = setInterval(
      () =>
        void this.check().catch(() =>
          Logger.warn('Không lưu được mẫu giám sát', 'Monitor'),
        ),
      15000,
    );
    this.timer.unref();
  }
  onApplicationBootstrap() {
    setTimeout(
      () =>
        void this.check().catch(() =>
          Logger.warn('Không lấy được mẫu đầu tiên', 'Monitor'),
        ),
      1500,
    ).unref();
  }
  async onModuleDestroy() {
    securityEvents.off('notice',this.alerts.security);
    clearInterval(this.timer);
    this.changes.complete();
    await this.active;
    await this.alerts.stop();
    this.db.close();
  }
  check() {
    if (this.active) return this.active;
    if (Date.now() - this.last < 2500) return Promise.resolve();
    this.active = this.probe().finally(() => {
      this.active = undefined;
    });
    return this.active;
  }
  private async probe() {
    const sample: Sample = {
      at: Date.now(),
      api: null,
      db: null,
      media: null,
      disk: null,
      total: 0,
      free: 0,
      connections: 0,
      limit: 0,
      dbSize: 0,
    };
    async function measure(fn: () => Promise<unknown>) {
      const start = performance.now();
      let timer: NodeJS.Timeout | undefined;
      try {
        await Promise.race([
          fn(),
          new Promise((_, reject) => {
            timer = setTimeout(reject, 5500);
          }),
        ]);
        return Math.max(1, Math.round(performance.now() - start));
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    }
    const [api, db, media] = await Promise.all([
      measure(async () => {
        const r = await fetch(
          'http://127.0.0.1:' +
            (process.env.PORT || 3000) +
            '/api/v1/admin/monitor/ping',
          { signal: AbortSignal.timeout(4500) },
        );
        if (!r.ok || (await r.text()) !== 'ok') throw Error();
      }),
      measure(async () => {
        const [row] = await this.prisma.$queryRaw<
          { connections: number; lim: number; size: bigint }[]
        >`SELECT count(*)::int AS connections,current_setting('max_connections')::int AS lim,pg_database_size(current_database()) AS size FROM pg_stat_activity WHERE backend_type='client backend'`;
        sample.connections = row.connections;
        sample.limit = row.lim;
        sample.dbSize = Number(row.size);
      }),
      measure(() => this.media.checkBucket()),
      measure(async () => {
        const s = await statfs(this.backup?.directory() ?? this.root);
        if (s.blocks) {
          sample.free = s.bavail * s.bsize;
          sample.total = s.blocks * s.bsize;
          sample.disk = Math.round(1000 * (1 - s.bavail / s.blocks)) / 10;
        }
      }),
    ]);
    this.record({ ...sample, api, db, media });
    this.last = Date.now();
  }
  record(s: Sample) {
    const d = this.db;
    d.exec('BEGIN IMMEDIATE');
    try {
      d.prepare(
        'INSERT OR REPLACE INTO samples VALUES(?,?,?,?,?,?,?,?,?,?)',
      ).run(
        s.at,
        s.api,
        s.db,
        s.media,
        s.disk,
        s.total,
        s.free,
        s.connections,
        s.limit,
        s.dbSize,
      );
      const limits = this.alerts.limits();
      for (const key of Object.keys(thresholds) as (keyof typeof thresholds)[])
        this.alerts.transition(key, reason(key, s[key], limits), s.at);
      d.prepare('DELETE FROM samples WHERE at<?').run(s.at - 604800000);
      d.prepare('DELETE FROM events WHERE ended<?').run(s.at - 90 * 86400000);
      d.exec('COMMIT');
    } catch (e) {
      d.exec('ROLLBACK');
      throw e;
    }
    this.changes.next();
    void this.alerts.flush();
  }
  ack(id: number) {
    this.db
      .prepare(
        'UPDATE events SET seen=? WHERE id=? AND ended IS NULL AND seen IS NULL',
      )
      .run(Date.now(), id);
    this.changes.next();
    return { ok: true };
  }
  securityCount(){
 return Number(this.db.prepare("SELECT count(*) AS n FROM notices WHERE title LIKE 'Bảo mật ·%' AND at>=?").get(Date.now()-86400000)?.n??0)
 }
  list(hours: number) {
    const step = (hours * 3600000) / 60;
    return {
      latest:
        this.db
          .prepare(
            'SELECT *,lim AS "limit" FROM samples ORDER BY at DESC LIMIT 1',
          )
          .get() ?? null,
      events: this.db
        .prepare(
          'SELECT * FROM events ORDER BY ended IS NULL DESC,started DESC LIMIT 150',
        )
        .all() as unknown as Incident[],
      points: this.db
        .prepare(
          'SELECT max(at) at,round(avg(api)) api,round(avg(db)) db,round(avg(media)) media,round(avg(disk),1) disk FROM samples WHERE at>=? GROUP BY CAST(at/? AS INTEGER) ORDER BY at',
        )
        .all(Date.now() - hours * 3600000, step),
    };
  }
}

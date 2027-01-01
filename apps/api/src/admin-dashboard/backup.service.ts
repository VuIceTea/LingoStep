import {
  Injectable,
  ConflictException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { mkdirSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { randomUUID, createHash } from 'node:crypto';
import { capture, recover } from './backup-files.js';
import {
  plan,
  type Plan,
  type Job,
  type Scope,
  type Command,
} from './dto/backup.dto.js';
export function due(p: Plan, now: number, since: number) {
  const local = new Date(now + 25200000),
    day = local.toISOString().slice(0, 10),
    time = Date.parse(day + 'T' + p.hour + ':00+07:00');
  return p.enabled &&
    time > since &&
    time <= now &&
    (p.frequency === 'day' ||
      (p.frequency === 'week'
        ? local.getUTCDay() === 1
        : local.getUTCDate() === 1))
    ? day
    : null;
}
@Injectable()
export class BackupService {
  private root = '';
  private db!: DatabaseSync;
  private timer?: NodeJS.Timeout;
  private task?: Promise<void>;
  onModuleInit() {
    const u = new URL(process.env.DATABASE_URL!);
    this.root = join(
      process.env.BACKUP_DIRECTORY || join(homedir(), '.lingostep', 'backups'),
      createHash('sha256')
        .update(u.host + u.pathname)
        .digest('hex')
        .slice(0, 16),
    );
    mkdirSync(this.root, { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(join(this.root, 'history.sqlite'));
    this.db.exec(`PRAGMA busy_timeout=3000;
CREATE TABLE IF NOT EXISTS config(id INTEGER PRIMARY KEY,data TEXT,updated INTEGER);
CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,code TEXT,scope TEXT,actor TEXT,started INTEGER,finished INTEGER,bytes INTEGER DEFAULT 0,state TEXT,error TEXT DEFAULT '',source TEXT,expired INTEGER DEFAULT 0,slot TEXT UNIQUE,pid INTEGER);
CREATE UNIQUE INDEX IF NOT EXISTS busy ON jobs(state) WHERE state='running';`);
    this.db.prepare('INSERT OR IGNORE INTO config VALUES(1,?,0)').run(
      JSON.stringify({
        scope: 'db',
        enabled: false,
        hour: '02:00',
        frequency: 'day',
        keep: 30,
      }),
    );
    this.timer = setInterval(() => this.tick(), 30000);
    this.timer.unref();
    this.tick();
  }
  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.task;
    this.db?.close();
  }
  private config() {
    const row = this.db.prepare('SELECT * FROM config').get()!;
    return {
      plan: plan.parse(JSON.parse(String(row.data))),
      updated: Number(row.updated),
    };
  }
  list() {
    return {
      plan: this.config().plan,
      rows: this.db
        .prepare(
          'SELECT id,code,scope,actor,started,finished,state,bytes,error,source,expired FROM jobs ORDER BY started DESC',
        )
        .all() as unknown as Job[],
    };
  }
  private tick() {
    try {
      const pending = this.db
        .prepare("SELECT pid FROM jobs WHERE state='running'")
        .get();
      if (pending) {
        try {
          process.kill(Number(pending.pid), 0);
          return;
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code !== 'ESRCH') return;
          this.db
            .prepare(
              "UPDATE jobs SET state='failed',error='Tiến trình bị gián đoạn',finished=? WHERE state='running' AND pid=?",
            )
            .run(Date.now(), pending.pid);
        }
      }
      const { plan: p, updated } = this.config(),
        slot = due(p, Date.now(), updated);
      if (
        slot &&
        !this.db.prepare('SELECT id FROM jobs WHERE slot=?').get(slot)
      )
        this.start(p.scope, 'Tự động', null, slot);
    } catch {
      Logger.warn('Không kiểm tra được lịch sao lưu', 'Backup');
    }
  }
  execute(input: Command, actor: string) {
    if (input.action === 'schedule')
      this.db
        .prepare('UPDATE config SET data=?,updated=? WHERE id=1')
        .run(JSON.stringify(input.plan), Date.now());
    else if (input.action === 'backup') this.start(input.scope, actor, null);
    else {
      const row = this.db
        .prepare(
          "SELECT * FROM jobs WHERE id=? AND source IS NULL AND state='done' AND expired=0",
        )
        .get(input.id) as unknown as Job;
      if (!row || input.confirm !== row.code)
        throw new BadRequestException('Mã xác nhận không hợp lệ.');
      this.start(row.scope, actor, row);
    }
    return this.list();
  }
  private start(
    scope: Scope,
    actor: string,
    source: Job | null,
    slot: string | null = null,
  ) {
    const id = randomUUID(),
      code = source?.code ?? 'BK-' + id.slice(0, 8).toUpperCase();
    if (
      !this.db
        .prepare(
          "INSERT OR IGNORE INTO jobs(id,code,scope,actor,started,state,source,slot,pid) VALUES(?,?,?,?,?,'running',?,?,?)",
        )
        .run(
          id,
          code,
          scope,
          actor,
          Date.now(),
          source?.id ?? null,
          slot,
          process.pid,
        ).changes
    )
      throw new ConflictException('Đang có tác vụ khác.');
    this.task = this.work(id, scope, source, slot).catch(() =>
      Logger.error('Lỗi cập nhật lịch sử sao lưu', 'Backup'),
    );
  }
  private async work(
    id: string,
    scope: Scope,
    source: Job | null,
    slot: string | null,
  ) {
    const dir = join(this.root, id);
    let size = 0,
      error = '';
    try {
      if (source) {
        const safety = randomUUID();
        try {
          const bytes = await capture(join(this.root, safety), scope);
          this.db
            .prepare(
              "INSERT INTO jobs(id,code,scope,actor,started,finished,state,bytes) VALUES(?,?,?,?,?,?,'done',?)",
            )
            .run(
              safety,
              'BK-' + safety.slice(0, 8).toUpperCase(),
              scope,
              'Trước khôi phục',
              Date.now(),
              Date.now(),
              bytes,
            );
        } catch {
          await rm(join(this.root, safety), { recursive: true, force: true });
          throw Error('safety');
        }
        await recover(join(this.root, source.id), scope);
        size = source.bytes;
      } else size = await capture(dir, scope);
    } catch (e) {
      const reason = (e as Error).message;
      error =
        reason === 'safety'
          ? 'Không tạo được bản dự phòng. Đã dừng khôi phục.'
          : reason === 'hash'
            ? 'Bản sao không toàn vẹn.'
            : source
              ? 'Khôi phục gặp lỗi. Kiểm tra dữ liệu và bản dự phòng.'
              : scope === 'db'
                ? 'Kiểm tra PostgreSQL, pg_dump và dung lượng ổ đĩa.'
                : 'Kiểm tra kết nối kho media, quyền truy cập và ổ đĩa.';
      if (!source)
        await rm(dir, { force: true, recursive: true }).catch(() => undefined);
    }
    if (!error && slot) {
      try {
        const cutoff = Date.now() - this.config().plan.keep * 86400000;
        for (const r of this.db
          .prepare(
            "SELECT id FROM jobs WHERE slot IS NOT NULL AND state='done' AND expired=0 AND started<? AND scope=?",
          )
          .all(cutoff, scope)) {
          await rm(join(this.root, String(r.id)), {
            recursive: true,
            force: true,
          });
          this.db.prepare('UPDATE jobs SET expired=1 WHERE id=?').run(r.id);
        }
      } catch {
        Logger.warn('Chưa dọn được bản sao hết hạn', 'Backup');
      }
    }
    this.db
      .prepare('UPDATE jobs SET state=?,finished=?,bytes=?,error=? WHERE id=?')
      .run(error ? 'failed' : 'done', Date.now(), size, error, id);
  }
}

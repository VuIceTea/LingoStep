import { BadRequestException, Logger } from '@nestjs/common';
import type { DatabaseSync } from 'node:sqlite';
import type { Mailer } from '@nestjs/mail';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { AlertInput } from './dto/monitor.dto.js';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { emailVerificationConfig } from '../auth/email-verification.config.js';
export const defaults = { api: 500, db: 300, media: 1500, disk: 85 };
const names = {
  api: 'API',
  db: 'PostgreSQL',
  media: 'Kho media',
  disk: 'Ổ lưu trữ',
};
type Metric = keyof typeof names;
type Delivery = {
  id: number;
  recipient: string;
  title: string;
  body: string;
  attempt: number;
};
export class MonitorAlerts {
  private sending?: Promise<void>;
  constructor(
    private db: DatabaseSync,
    private prisma: PrismaService,
    private mailer?: Mailer,
  ) {
    db.exec(`CREATE TABLE IF NOT EXISTS limits33(id INTEGER PRIMARY KEY, config TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS subscriptions(uid TEXT PRIMARY KEY,email TEXT,seen INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS notices(id INTEGER PRIMARY KEY AUTOINCREMENT,event INTEGER,at INTEGER,title TEXT,body TEXT,restored INTEGER,UNIQUE(event,restored,at));
CREATE TABLE IF NOT EXISTS deliveries(id INTEGER,recipient TEXT,attempt INTEGER DEFAULT 0,due INTEGER DEFAULT 0,PRIMARY KEY(id,recipient));`);
  }
  limits(): typeof defaults {
    const row = this.db.prepare('SELECT config FROM limits33 WHERE id=1').get();
    return row ? JSON.parse(String(row.config)) : defaults;
  }
  settings(me: CurrentAccount) {
    const sub = this.db
      .prepare('SELECT email FROM subscriptions WHERE uid=?')
      .get(me.id);
    return {
      limits: this.limits(),
      email: sub?.email === me.email,
      address: me.email,
      verified: me.emailVerified,
      transport: emailVerificationConfig().mode,
    };
  }
  configure(me: CurrentAccount, input: AlertInput) {
    if (
      input.email &&
      (!me.emailVerified || emailVerificationConfig().mode === 'disabled')
    )
      throw new BadRequestException(
        'Cần xác minh email và bật dịch vụ gửi thư.',
      );
    const db = this.db;
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('INSERT OR REPLACE INTO limits33 VALUES(1,?)').run(
        JSON.stringify(input.limits),
      );
      db.prepare(
        'INSERT INTO subscriptions(uid,email) VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET email=excluded.email',
      ).run(me.id, input.email ? me.email : null);
      if (!input.email)
        db.prepare('DELETE FROM deliveries WHERE recipient=?').run(me.id);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    return this.settings(me);
  }
  security=(reason:string,body:string)=>{
    const id=this.db.prepare('INSERT INTO notices(at,title,body,restored) VALUES(?,?,?,0)').run(Date.now(),'Bảo mật · '+reason,body).lastInsertRowid;
    this.db.prepare('INSERT INTO deliveries(id,recipient) SELECT ?,uid FROM subscriptions WHERE email IS NOT NULL').run(id);
    void this.flush();
  };
  inbox(uid: string) {
    const seen = Number(
      this.db.prepare('SELECT seen FROM subscriptions WHERE uid=?').get(uid)
        ?.seen ?? 0,
    );
    return {
      seen,
      unread: Number(
        this.db.prepare('SELECT count(*) n FROM notices WHERE id>?').get(seen)
          ?.n,
      ),
      items: this.db
        .prepare(
          'SELECT id,title,body,at,restored FROM notices ORDER BY id DESC LIMIT 30',
        )
        .all(),
    };
  }
  read(uid: string, id: number) {
    this.db
      .prepare(
        'INSERT INTO subscriptions(uid,seen) SELECT ?,id FROM notices WHERE id=? ON CONFLICT(uid) DO UPDATE SET seen=max(seen,excluded.seen)',
      )
      .run(uid, id);
    return this.inbox(uid);
  }
  transition(metric: Metric, reason: string, at: number) {
    const db = this.db,
      prior = db
        .prepare(
          'SELECT id,reason,started FROM events WHERE ended IS NULL AND metric=?',
        )
        .get(metric);
    if (!prior && !reason) return;
    if (prior && reason) {
      if (prior.reason !== reason)
        db.prepare('UPDATE events SET reason=? WHERE id=?').run(
          reason,
          prior.id,
        );
      return;
    }
    if (prior)
      db.prepare('UPDATE events SET ended=? WHERE id=?').run(at, prior.id);
    const event =
      prior?.id ??
      db
        .prepare('INSERT INTO events(metric,started,reason) VALUES(?,?,?)')
        .run(metric, at, reason).lastInsertRowid;
    const title = (prior ? 'Đã phục hồi · ' : 'Cảnh báo · ') + names[metric];
    const body = prior
      ? 'Chỉ số trở lại bình thường sau ' +
        Math.max(1, Math.round((at - Number(prior.started)) / 1000)) +
        ' giây. Sự cố trước đó: ' +
        prior.reason
      : reason;
    const id = db
      .prepare(
        'INSERT INTO notices(event,at,title,body,restored) VALUES(?,?,?,?,?)',
      )
      .run(event, at, title, body, prior ? 1 : 0).lastInsertRowid;
    db.prepare(
      'INSERT INTO deliveries(id,recipient) SELECT ?,uid FROM subscriptions WHERE email IS NOT NULL',
    ).run(id);
  }
  flush() {
    if (!this.sending)
      this.sending = this.deliver()
        .catch(() => {
          Logger.warn('Không xử lý được hàng đợi thư giám sát', 'Monitor');
        })
        .finally(() => {
          this.sending = undefined;
        });
    return this.sending;
  }
  async stop() {
    await this.sending;
  }
  private async deliver() {
    if (!this.mailer) return;
    const db = this.db,
      now = Date.now();
    db.prepare('DELETE FROM notices WHERE at<?').run(now - 90 * 86400000);
    db.prepare(
      'DELETE FROM deliveries WHERE id NOT IN (SELECT id FROM notices WHERE at>=?)',
    ).run(now - 86400000);
    const list = db
      .prepare(
        'SELECT d.id,d.recipient,d.attempt,n.title,n.body FROM deliveries d JOIN notices n ON n.id=d.id WHERE d.due<=? AND NOT EXISTS (SELECT 1 FROM deliveries x WHERE x.recipient=d.recipient AND x.id<d.id) ORDER BY d.id LIMIT 10',
      )
      .all(now) as unknown as Delivery[];
    for (const r of list) {
      if (
        !db
          .prepare(
            'UPDATE deliveries SET due=? WHERE id=? AND recipient=? AND due<=?',
          )
          .run(now + 180000, r.id, r.recipient, now).changes
      )
        continue;
      try {
        const user = await this.prisma.user.findFirst({
          where: {
            id: r.recipient,
            status: 'active',
            email_verified_at: { not: null },
            roles: { some: { role: 'admin' } },
          },
          select: { email: true },
        });
        const email = db
          .prepare('SELECT email FROM subscriptions WHERE uid=?')
          .get(r.recipient)?.email;
        if (user && user.email === email) {
          const url = new URL(
            r.title.startsWith('Bảo mật ·') ? '/admin/sessions' : '/admin/monitor',
            emailVerificationConfig().verifyUrl!,
          );
          await this.mailer.send({
            to: user.email,
            subject: '[LingoStep] ' + r.title,
            text: r.title + '\n' + r.body + '\n\nXem giám sát: ' + url.href,
            retry: false,
            signal: AbortSignal.timeout(10000),
          });
        }
        db.prepare('DELETE FROM deliveries WHERE id=? AND recipient=?').run(
          r.id,
          r.recipient,
        );
      } catch {
        Logger.warn('Thư giám sát chưa gửi được, sẽ thử lại', 'Monitor');
        db.prepare(
          'UPDATE deliveries SET attempt=attempt+1,due=? WHERE id=? AND recipient=?',
        ).run(
          Date.now() + Math.min(900000, 30000 * 2 ** r.attempt),
          r.id,
          r.recipient,
        );
      }
    }
  }
}

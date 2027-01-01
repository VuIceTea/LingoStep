import { Injectable, Logger } from '@nestjs/common';
import { Mailer } from '@nestjs/mail';
import { PrismaService } from '../prisma/prisma.service.js';
import { emailVerificationConfig } from './email-verification.config.js';

type Params = {
  event: string;
  recipient: string;
  uid?: string;
  name?: string;
  course?: string;
  amount?: number;
  title?: string;
  content?: string;
  link?: string;
  job?: number;
  contactReply?: number;
};
const paths: Record<string, string> = {
  welcome: '/courses',
  payment: '/my-orders',
  support: '/support',
  enrollment: '/my-courses',
  certificate: '/my-certificates',
  contact: '/contact',
};
export function renderMail(
  t: { subject: string; body: string; label: string },
  p: Params,
) {
  const values: Record<string, string> = {
    tên: p.name || 'bạn',
    'khóa học': p.course || '',
    'học phí': (p.amount || 0).toLocaleString('vi-VN') + ' ₫',
    'tiêu đề': p.title || '',
    'nội dung': p.content || '',
  };
  const fill = (s: string) =>
    s.replace(/\{([^{}]+)\}/g, (all, k: string) =>
      Object.hasOwn(values, k) ? values[k] : all,
    );
  const subject = fill(t.subject)
    .replace(/[\r\n]+/g, ' ')
    .slice(0, 240);
  const secure = p.event === 'verify' || p.event === 'reset';
  const body = [
    'Chào ' + (p.name || 'bạn') + ',',
    fill(t.body),
    p.content && !t.body.includes('{nội dung}') ? p.content : '',
    secure
      ? 'Liên kết có hiệu lực trong ' +
        (p.event === 'reset' ? 15 : 30) +
        ' phút. Nếu bạn không yêu cầu, hãy bỏ qua thư này.'
      : '',
    fill(t.label) +
      ': ' +
      (secure
        ? '[Liên kết bảo mật được ẩn]'
        : p.link ||
          new URL(
            paths[p.event],
            process.env.WEB_AUTH_ORIGIN || 'http://localhost:3001',
          ).href),
    'Trân trọng,\nĐội ngũ LingoStep',
  ]
    .filter(Boolean)
    .join('\n\n');
  return {
    subject,
    body,
    text: secure
      ? body.replace('[Liên kết bảo mật được ẩn]', () => p.link!)
      : body,
  };
}
export async function sendSystem(db: PrismaService, mail: Mailer, p: Params) {
  if (p.uid && !p.name && p.event !== 'alert') {
    const account = await db.user.findFirst({
      where: { id: p.uid, email: p.recipient, status: 'active' },
      select: { display_name: true },
    });
    if (!account) throw new Error('Recipient changed');
    p = { ...p, name: account.display_name };
  }
  const template = await db.emailTemplate.findUniqueOrThrow({
    where: { event: p.event },
  });
  const { subject, body, text } = renderMail(template, p);
  const id = await db.$transaction(async (tx) => {
    if (p.job && !(await tx.mailJob.deleteMany({ where: { id: p.job } })).count)
      return;
    if (p.contactReply) {
      await tx.contactReply.update({
        where: { id: p.contactReply },
        data: { subject, rendered: body },
      });
      return -1;
    }
    return (
      await tx.mailAttempt.create({
        data: {
          uid: p.uid,
          event: p.event,
          recipient: p.recipient,
          subject,
          body,
          state: 'sending',
        },
      })
    ).id;
  });
  if (!id) return;
  await transmit(db, mail, id, p.recipient, subject, text);
}
export async function transmit(
  db: PrismaService,
  mail: Mailer,
  id: number,
  to: string,
  subject: string,
  text: string,
) {
  try {
    await mail.send({
      to,
      subject,
      text,
      retry: false,
      signal: AbortSignal.timeout(10000),
    });
  } catch (e) {
    if (id > 0)
      await db.mailAttempt.update({ where: { id }, data: { state: 'failed' } });
    throw e;
  }
  if (id > 0)
    await db.mailAttempt
      .update({
        where: { id },
        data: {
          state: emailVerificationConfig().mode === 'smtp' ? 'sent' : 'preview',
        },
      })
      .catch(() => Logger.error('Không lưu được kết quả thư ' + id));
}
@Injectable()
export class MailWorker {
  constructor(
    private db: PrismaService,
    private mail: Mailer,
  ) {}
  private timer?: NodeJS.Timeout;
  private running = false;
  onModuleInit() {
    this.timer = setInterval(() => void this.flush(), 5000);
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }
  async flush() {
    if (this.running || emailVerificationConfig().mode === 'disabled') return;
    this.running = true;
    try {
      for (const job of await this.db.mailJob.findMany({
        take: 20,
        orderBy: { id: 'asc' },
      })) {
        const u = await this.db.user.findFirst({
          where: {
            id: job.uid,
            status: 'active',
            email: job.recipient,
            email_verified_at: { not: null },
          },
          select: { display_name: true },
        });
        if (!u) {
          await this.db.mailJob.deleteMany({ where: { id: job.id } });
          continue;
        }
        await sendSystem(this.db, this.mail, {
          ...job,
          name: u.display_name,
          job: job.id,
        }).catch(() => Logger.warn('Không gửi được thư ' + job.event));
      }
    } catch {
      Logger.warn('Không đọc được hàng đợi email');
    } finally {
      this.running = false;
    }
  }
}

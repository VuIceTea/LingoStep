import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Mailer } from '@nestjs/mail';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service.js';
import { emailVerificationConfig } from '../auth/email-verification.config.js';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
const line = z
  .string()
  .trim()
  .min(1)
  .regex(/^[^\r\n\x00]+$/);
const body = z
  .string()
  .trim()
  .min(1)
  .max(2000)
  .refine((s) => !s.includes('\0'));
export const contactForm = z.strictObject({
  name: line.max(100),
  email: z.email().max(254),
  topic: z.enum([
    'Góp ý website',
    'Tư vấn khóa học',
    'Hợp tác',
    'Báo lỗi',
    'Khác',
  ]),
  title: line.max(160),
  body,
});
const target = { id: z.int().positive(), revision: z.int().nonnegative() };
export const updateContact = z.discriminatedUnion('action', [
  z.strictObject({
    ...target,
    action: z.literal('assign'),
    owner: z.uuid().nullable(),
  }),
  z.strictObject({
    ...target,
    action: z.literal('status'),
    status: z.enum(['new', 'working']),
  }),
  z.strictObject({
    ...target,
    action: z.literal('star'),
    starred: z.boolean(),
  }),
  z.strictObject({ ...target, action: z.literal('reply'), body }),
]);
const admin = { status: 'active', roles: { some: { role: 'admin' } } };
@Injectable()
export class ContactsService {
  constructor(
    private db: PrismaService,
    private mail: Mailer,
  ) {}
  async create(data: z.infer<typeof contactForm>) {
    await this.db.websiteContact.create({ data, select: { id: true } });
    return { ok: true };
  }
  async list() {
    const [rows, agents] = await this.db.$transaction([
      this.db.websiteContact.findMany({
        orderBy: { id: 'desc' },
        include: {
          replies: {
            orderBy: { id: 'asc' },
            select: {
              id: true,
              body: true,
              state: true,
              created: true,
              author: true,
            },
          },
        },
      }),
      this.db.user.findMany({
        where: admin,
        select: { id: true, display_name: true },
        orderBy: { display_name: 'asc' },
      }),
    ]);
    return { rows, agents, transport: emailVerificationConfig().mode };
  }
  async update(me: CurrentAccount, x: z.infer<typeof updateContact>) {
    const mode = emailVerificationConfig().mode;
    const pending = await this.db.$transaction(async (tx) => {
      const where = { id: x.id, revision: x.revision };
      const row = await tx.websiteContact.findFirst({ where });
      if (!row) throw new ConflictException();
      if (
        x.action === 'assign' &&
        x.owner &&
        !(await tx.user.findFirst({
          where: { id: x.owner, ...admin },
          select: { id: true },
        }))
      )
        throw new BadRequestException();
      if (x.action === 'status' && row.status === 'answered')
        throw new BadRequestException();
      const changes =
        x.action === 'assign'
          ? {
              owner_id: x.owner,
              ...(row.status === 'new' && x.owner ? { status: 'working' } : {}),
            }
          : x.action === 'status'
            ? { status: x.status }
            : x.action === 'star'
              ? { starred: x.starred }
              : {};
      const result = await tx.websiteContact.updateMany({
        where,
        data: { ...changes, revision: { increment: 1 } },
      });
      if (!result.count) throw new ConflictException();
      if (x.action !== 'reply') return;
      if (mode === 'disabled') throw new ServiceUnavailableException();
      if (
        await tx.contactReply.findFirst({
          where: {
            contact_id: x.id,
            state: 'sending',
            created: { gt: new Date(Date.now() - 300000) },
          },
        })
      )
        throw new ConflictException();
      const reply = await tx.contactReply.create({
        data: {
          contact_id: x.id,
          author: me.displayName,
          body: x.body,
          state: 'sending',
        },
      });
      return { row, reply };
    });
    if (!pending) return { ok: true };
    const { row, reply } = pending;
    try {
      await this.mail.send({
        to: row.email,
        subject: '[LingoStep] Phản hồi #LH-' + row.id + ' · ' + row.title,
        text:
          'Chào ' +
          row.name +
          ',\n\n' +
          reply.body +
          '\n\nTrân trọng,\nĐội ngũ LingoStep',
      });
    } catch {
      await this.db.contactReply.update({
        where: { id: reply.id },
        data: { state: 'failed' },
      });
      throw new ServiceUnavailableException();
    }
    await this.db.$transaction(async (tx) => {
      await tx.contactReply.update({
        where: { id: reply.id },
        data: { state: mode === 'smtp' ? 'sent' : 'preview' },
      });
      if (mode === 'smtp') {
        await tx.websiteContact.update({
          where: { id: x.id },
          data: { status: 'answered', revision: { increment: 1 } },
        });
        await tx.websiteContact.updateMany({
          where: { id: x.id, owner_id: null },
          data: { owner_id: me.id },
        });
      }
    });
    return { ok: true, transport: mode };
  }
}

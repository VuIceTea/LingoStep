import {
  Controller,
  Get,
  Post,
  Body,
  ConflictException,
  Header,
} from '@nestjs/common';
import { Mailer } from '@nestjs/mail';
import { PasswordResetService } from '../auth/password-reset.service.js';
import { EmailVerificationService } from '../auth/email-verification.service.js';
import { transmit } from '../auth/system-mail.js';
import { emailVerificationConfig } from '../auth/email-verification.config.js';
import { ServiceUnavailableException } from '@nestjs/common';
import { z } from 'zod';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { PrismaService } from '../prisma/prisma.service.js';
const line = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[^\r\n\x00]+$/);
const fields = {
  name: line,
  category: line,
  subject: line,
  body: z
    .string()
    .trim()
    .min(1)
    .max(5000)
    .refine((s) => !s.includes('\0')),
  label: line,
};
export const templateInput = z.union([
  z.strictObject(fields),
  z.strictObject({
    ...fields,
    id: z.int().positive(),
    revision: z.int().nonnegative(),
  }),
]);
@Controller('admin/emails')
@Roles(Role.ADMIN)
export class EmailsController {
  constructor(
    private db: PrismaService,
    private mail: Mailer,
    private reset: PasswordResetService,
    private verify: EmailVerificationService,
  ) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list() {
    const [templates, replies, attempts] = await this.db.$transaction([
      this.db.emailTemplate.findMany({
        orderBy: { id: 'asc' },
      }),
      this.db.contactReply.findMany({
        where: { state: { in: ['sent', 'sending', 'failed'] } },
        orderBy: { id: 'desc' },
        select: {
          id: true,
          created: true,
          body: true,
          subject: true,
          rendered: true,
          state: true,
          contact: {
            select: {
              id: true,
              name: true,
              email: true,
              title: true,
              revision: true,
              replies: {
                orderBy: { id: 'desc' },
                take: 1,
                select: { id: true },
              },
            },
          },
        },
      }),
      this.db.mailAttempt.findMany({ orderBy: { id: 'desc' } }),
    ]);
    const seen = new Set<string>();
    const history = attempts.map(
      ({
        id,
        event,
        uid,
        recipient,
        subject,
        body,
        state,
        created,
        claimed,
      }) => {
        const key = event + uid;
        const retry =
          state === 'failed' &&
          !claimed &&
          event !== 'alert' &&
          (!['verify', 'reset'].includes(event) ||
            (!seen.has(key) &&
              Date.now() - created.getTime() <
                (event === 'reset' ? 15 : 30) * 60000))
            ? { attempt: id }
            : null;
        seen.add(key);
        return {
          id: -id,
          to: recipient,
          name: event,
          subject,
          body,
          state,
          created,
          retry,
        };
      },
    );
    return {
      bindings: Object.fromEntries(templates.map((t) => [t.id, t.event])),
      templates: templates.map(({ event: _, ...t }) => t),
      logs: [
        ...history,
        ...replies.map(({ contact, ...r }) => ({
          ...r,
          to: contact.email,
          name: contact.name,
          subject:
            r.subject ||
            '[LingoStep] Phản hồi #LH-' + contact.id + ' · ' + contact.title,
          retry:
            r.state === 'failed' && contact.replies[0]?.id === r.id
              ? { id: contact.id, revision: contact.revision }
              : null,
        })),
      ].sort((a, b) => b.created.getTime() - a.created.getTime()),
    };
  }
  @Post('retry') async retry(
    @Body({ schema: z.strictObject({ attempt: z.int().positive() }) })
    input: {
      attempt: number;
    },
  ) {
    const mode = emailVerificationConfig().mode;
    if (mode === 'disabled') throw new ServiceUnavailableException();
    const row = await this.db.mailAttempt.findUnique({
      where: { id: input.attempt },
    });
    if (
      !row?.uid ||
      row.event === 'alert' ||
      row.state !== 'failed' ||
      row.claimed
    )
      throw new ConflictException();
    const auth = ['verify', 'reset'].includes(row.event);
    const user = await this.db.user.findFirst({
      where: {
        id: row.uid,
        email: row.recipient,
        status: 'active',
        ...(row.event === 'verify'
          ? { email_verified_at: null }
          : row.event === 'reset'
            ? { has_password: true }
            : { email_verified_at: { not: null } }),
      },
    });
    if (
      !user ||
      (auth &&
        (Date.now() - row.created.getTime() >
          (row.event === 'reset' ? 15 : 30) * 60000 ||
          (await this.db.mailAttempt.findFirst({
            where: { uid: row.uid, event: row.event, id: { gt: row.id } },
          }))))
    )
      throw new ConflictException();
    const result = await this.db.mailAttempt.updateMany({
      where: { id: row.id, claimed: false },
      data: { claimed: true },
    });
    if (!result.count) throw new ConflictException();
    try {
      if (row.event === 'reset') {
        if (!(await this.reset.deliver(row.uid, row.recipient)))
          throw new ConflictException();
      } else if (row.event === 'verify') {
        if ((await this.verify.request(row.uid)).status !== 'verification_sent')
          throw new ConflictException();
      } else {
        const next = await this.db.mailAttempt.create({
          data: {
            uid: row.uid,
            event: row.event,
            recipient: row.recipient,
            subject: row.subject,
            body: row.body,
            state: 'sending',
          },
        });
        await transmit(
          this.db,
          this.mail,
          next.id,
          row.recipient,
          row.subject,
          row.body,
        );
      }
      return { transport: mode };
    } catch (e) {
      if (
        !(await this.db.mailAttempt.findFirst({
          where: { uid: row.uid, event: row.event, id: { gt: row.id } },
        }))
      )
        await this.db.mailAttempt.update({
          where: { id: row.id },
          data: { claimed: false },
        });
      if (e instanceof ConflictException) throw e;
      throw new ServiceUnavailableException();
    }
  }
  @Post() async save(
    @Body({ schema: templateInput }) input: z.infer<typeof templateInput>,
  ) {
    if (!('id' in input))
      return this.db.emailTemplate.create({
        data: input,
        omit: { event: true },
      });
    const { id, revision, ...data } = input;
    const [saved] = await this.db.emailTemplate.updateManyAndReturn({
      where: { id, revision },
      data: { ...data, revision: { increment: 1 } },
    });
    if (!saved) throw new ConflictException();
    const { event: _, ...output } = saved;
    return output;
  }
}

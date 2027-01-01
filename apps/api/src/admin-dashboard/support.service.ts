import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { z } from 'zod';
const id = z.int().positive(),
  body = z.string().trim().min(1).max(4000);
export const studentInput = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('create'),
    title: z.string().trim().min(1).max(160),
    topic: z.enum([
      'Thanh toán',
      'Khóa học',
      'Tài khoản',
      'Chứng chỉ',
      'Góp ý',
      'Khác',
    ]),
    body,
  }),
  z.strictObject({ action: z.literal('reply'), id, body }),
]);
const base = { id, revision: z.int().nonnegative() };
export const adminInput = z.discriminatedUnion('action', [
  z.strictObject({
    ...base,
    action: z.literal('assign'),
    owner: z.uuid().nullable(),
  }),
  z.strictObject({
    ...base,
    action: z.literal('status'),
    status: z.enum(['new', 'working', 'resolved']),
  }),
  z.strictObject({
    ...base,
    action: z.literal('priority'),
    urgent: z.boolean(),
  }),
  z.strictObject({ ...base, action: z.enum(['reply', 'note']), body }),
]);
const agent = { status: 'active', roles: { some: { role: 'admin' } } };
const person = { id: true, display_name: true };
@Injectable()
export class SupportService {
  constructor(private db: PrismaService) {}
  async list(student?: string) {
    const rows = await this.db.supportTicket.findMany({
      where: student === undefined ? {} : { student_id: student },
      orderBy: [{ updated: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        title: true,
        topic: true,
        status: true,
        student: { select: person },
        revision: true,
        urgent: true,
        owner_id: true,
        messages: {
          where: student === undefined ? {} : { internal: false },
          orderBy: { id: 'asc' },
          select: {
            id: true,
            body: true,
            created: true,
            internal: true,
            author: { select: { display_name: true } },
            author_id: true,
          },
        },
      },
    });
    return {
      agents:
        student === undefined
          ? await this.db.user.findMany({
              where: agent,
              select: person,
              orderBy: { display_name: 'asc' },
            })
          : [],
      rows: rows.map(
        ({
          student: who,
          owner_id,
          urgent,
          revision,
          messages,
          ...ticket
        }) => ({
          ...ticket,
          ...(student === undefined ? { owner_id, urgent, revision } : {}),
          name: who.display_name,
          messages: messages.map(({ author, author_id, ...m }) => ({
            ...m,
            name: author?.display_name ?? 'LingoStep',
            student: author_id === who.id,
          })),
        }),
      ),
    };
  }
  async student(me: string, x: z.infer<typeof studentInput>) {
    const messages = { create: { body: x.body, author_id: me } };
    if (x.action === 'create')
      return this.db.supportTicket.create({
        data: { title: x.title, topic: x.topic, student_id: me, messages },
        select: { id: true },
      });
    return this.db.$transaction(async (tx) => {
      const result = await tx.supportTicket.updateMany({
        where: { id: x.id, student_id: me, status: { not: 'resolved' } },
        data: { revision: { increment: 1 } },
      });
      if (!result.count) throw new NotFoundException();
      await tx.supportMessage.create({
        data: { ticket_id: x.id, ...messages.create },
      });
      return { id: x.id };
    });
  }
  async admin(me: string, x: z.infer<typeof adminInput>) {
    return this.db.$transaction(async (tx) => {
      const row = await tx.supportTicket.findUnique({ where: { id: x.id } });
      if (!row) throw new NotFoundException();
      if (
        x.action === 'assign' &&
        x.owner &&
        !(await tx.user.findFirst({
          where: { id: x.owner, ...agent },
          select: { id: true },
        }))
      )
        throw new BadRequestException();
      if (x.action === 'reply' && row.status === 'resolved')
        throw new BadRequestException();
      const data =
        x.action === 'status'
          ? { status: x.status }
          : x.action === 'priority'
            ? { urgent: x.urgent }
            : x.action === 'assign'
              ? {
                  owner_id: x.owner,
                  ...(x.owner && row.status === 'new'
                    ? { status: 'working' }
                    : {}),
                }
              : x.action === 'reply'
                ? { status: 'working', owner_id: row.owner_id ?? me }
                : {};
      const result = await tx.supportTicket.updateMany({
        where: { id: x.id, revision: x.revision },
        data: { ...data, revision: { increment: 1 } },
      });
      if (!result.count) throw new ConflictException();
      if (x.action === 'note' || x.action === 'reply')
        await tx.supportMessage.create({
          data: {
            ticket_id: x.id,
            author_id: me,
            body: x.body,
            internal: x.action === 'note',
          },
        });
      return { id: x.id };
    });
  }
}

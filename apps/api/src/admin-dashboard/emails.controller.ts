import {
  Controller,
  Get,
  Post,
  Body,
  ConflictException,
  Header,
} from '@nestjs/common';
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
  constructor(private db: PrismaService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list() {
    const [templates, replies] = await this.db.$transaction([
      this.db.emailTemplate.findMany({ orderBy: { id: 'asc' } }),
      this.db.contactReply.findMany({
        where: { state: { in: ['sent', 'sending', 'failed'] } },
        orderBy: { id: 'desc' },
        select: {
          id: true,
          created: true,
          body: true,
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
    ]);
    return {
      templates,
      logs: replies.map(({ contact, ...r }) => ({
        ...r,
        to: contact.email,
        name: contact.name,
        subject:
          '[LingoStep] Phản hồi #LH-' + contact.id + ' · ' + contact.title,
        retry:
          r.state === 'failed' && contact.replies[0]?.id === r.id
            ? { id: contact.id, revision: contact.revision }
            : null,
      })),
    };
  }
  @Post() async save(
    @Body({ schema: templateInput }) input: z.infer<typeof templateInput>,
  ) {
    if (!('id' in input)) return this.db.emailTemplate.create({ data: input });
    const { id, revision, ...data } = input;
    const [saved] = await this.db.emailTemplate.updateManyAndReturn({
      where: { id, revision },
      data: { ...data, revision: { increment: 1 } },
    });
    if (!saved) throw new ConflictException();
    return saved;
  }
}

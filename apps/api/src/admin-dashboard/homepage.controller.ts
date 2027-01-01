import {
  Body,
  Controller,
  Get,
  Post,
  Header,
  ConflictException,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { z } from 'zod';

const required = (n: number) => z.string().trim().min(1).max(n);
const link = required(300).regex(/^\/(?!\/)[^\\\s\x00-\x1f]*$/);
const keys = ['media', 'grid', 'book', 'test', 'cards', 'bolt'] as const;
const banner = z.strictObject({
  name: required(50),
  tag: z.string().max(70),
  title: required(70),
  accent: z.string().max(70),
  desc: z.string().max(350),
  cta: required(45),
  url: link,
  on: z.boolean(),
  img: required(100).regex(
    /^\/home\/(campus|writing|office|foundation|listening|essay|flashcard|cover-[a-f0-9-]{36})\.webp$/,
  ),
});
const area = z.strictObject({
  sym: z.enum(keys),
  title: required(100),
  on: z.boolean(),
  desc: z.string().max(350),
  items: z.string().max(400),
  url: z.union([link, z.literal('')]),
});
export const homepageSchema = z
  .strictObject({
    revision: z.int().nonnegative(),
    action: z.enum(['draft', 'publish']),
    content: z.strictObject({
      banners: z.array(banner).min(1).max(12),
      areas: z
        .array(area)
        .length(keys.length)
        .refine((rows) => new Set(rows.map((x) => x.sym)).size === keys.length),
    }),
  })
  .refine(
    ({ action, content: c }) =>
      action === 'draft' ||
      (c.areas.some((x) => x.on && x.sym !== 'bolt') &&
        (!c.areas.some((x) => x.sym === 'media' && x.on) ||
          c.banners.some((x) => x.on))),
  );
@Controller()
export class HomepageController {
  constructor(private db: PrismaService) {}
  @Public()
  @Get('homepage')
  @Header('Cache-Control', 'no-store')
  publicPage() {
    return this.db.homepage.findUniqueOrThrow({
      where: { id: 1 },
      select: { published: true },
    });
  }
  @Roles(Role.ADMIN)
  @Get('admin/homepage')
  @Header('Cache-Control', 'private, no-store')
  read() {
    return this.db.homepage.findUniqueOrThrow({ where: { id: 1 } });
  }
  @Roles(Role.ADMIN)
  @Post('admin/homepage')
  async save(
    @Body({ schema: homepageSchema }) input: z.infer<typeof homepageSchema>,
  ) {
    const { revision, action, content } = input;
    const { count } = await this.db.homepage.updateMany({
      where: { id: 1, revision },
      data: {
        revision: { increment: 1 },
        draft: content,
        ...(action === 'publish' ? { published: content } : {}),
      },
    });
    if (!count)
      throw new ConflictException('Trang chủ đã thay đổi. Vui lòng tải lại.');
    return { revision: revision + 1 };
  }
}

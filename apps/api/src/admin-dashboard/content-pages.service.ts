import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { z } from 'zod';
const content = z.strictObject({
  title: z.string().trim().min(1).max(65),
  slug: z
    .string()
    .max(90)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  description: z.string().trim().max(300),
  body: z.string().trim().min(1).max(20000),
  footer: z.boolean(),
});
export const pageInput = z
  .strictObject({
    id: z.string().min(1).max(50).optional(),
    revision: z.int().nonnegative(),
    action: z.enum(['draft', 'publish']),
    content,
  })
  .refine((x) => (x.id ? x.revision > 0 : x.revision === 0));
function adminPage(row: {
  id: string;
  revision: number;
  draft: unknown;
  published: unknown;
  updatedAt: Date;
}) {
  const draft = content.parse(row.draft),
    live = row.published ? content.parse(row.published) : null;
  return {
    id: row.id,
    revision: row.revision,
    draft,
    liveSlug: live?.slug ?? null,
    changed: JSON.stringify(draft) !== JSON.stringify(live),
    updatedAt: row.updatedAt,
  };
}
@Injectable()
export class ContentPagesService {
  constructor(private db: PrismaService) {}
  async list() {
    return (
      await this.db.contentPage.findMany({
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
      })
    ).map(adminPage);
  }
  async footer() {
    const rows = await this.db.contentPage.findMany({
      where: {
        liveSlug: { not: null },
        published: { path: ['footer'], equals: true },
      },
      select: { id: true, published: true },
      orderBy: { id: 'asc' },
    });
    return rows.map(({ id, published }) => {
      const { title, slug } = content.parse(published);
      return { id, title, slug };
    });
  }
  async read(slug: string) {
    const row = await this.db.contentPage.findUnique({
      where: { liveSlug: slug },
      select: { published: true },
    });
    if (!row?.published) throw new NotFoundException();
    return content.parse(row.published);
  }
  async save({
    id,
    revision,
    action,
    content: draft,
  }: z.infer<typeof pageInput>) {
    const { slug } = draft;
    const data = {
      slug,
      draft,
      ...(action === 'publish' ? { published: draft, liveSlug: slug } : {}),
    };
    try {
      const row = await this.db.$transaction(async (tx) => {
        const taken = await tx.contentPage.findFirst({
          where: {
            ...(id ? { id: { not: id } } : {}),
            OR: [{ slug }, { liveSlug: slug }],
          },
          select: { id: true },
        });
        if (taken) throw new ConflictException('Đường dẫn đã được sử dụng.');
        return id
          ? tx.contentPage.update({
              where: { id, revision },
              data: { ...data, revision: { increment: 1 } },
            })
          : tx.contentPage.create({ data });
      });
      return adminPage(row);
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'P2002')
        throw new ConflictException('Đường dẫn đã được sử dụng.');
      if (code === 'P2025')
        throw new ConflictException(
          'Trang đã thay đổi. Hãy tải lại trước khi lưu.',
        );
      throw e;
    }
  }
}

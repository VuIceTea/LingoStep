import { describe, it, expect, vi } from 'vitest';
import { ContentPagesService, pageInput } from './content-pages.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
const draft = {
  slug: 'gioi-thieu',
  footer: true,
  title: 'Giới thiệu',
  description: '',
  body: 'LingoStep',
};
function setup() {
  const contentPage = {
    findFirst: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
  };
  const db = {
    contentPage,
    $transaction: (fn: (tx: unknown) => unknown) => fn({ contentPage }),
  };
  return {
    p: contentPage,
    s: new ContentPagesService(db as unknown as PrismaService),
  };
}
describe('Content pages', () => {
  it('creates drafts without a public address', async () => {
    const { p, s } = setup();
    p.create.mockResolvedValue({ draft, published: null });
    expect(
      (await s.save({ revision: 0, content: draft, action: 'draft' })).liveSlug,
    ).toBeNull();
    expect(p.create.mock.calls[0][0].data).not.toHaveProperty('liveSlug');
  });
  it('keeps the public copy until publishing, including the footer flag', async () => {
    const { p, s } = setup();
    const content = { ...draft, slug: 'moi', footer: false };
    p.update.mockResolvedValue({ draft: content, published: draft });
    const args = { id: 'about', revision: 1, content };
    expect((await s.save({ ...args, action: 'draft' })).changed).toBe(true);
    expect(p.update.mock.calls[0][0].data).not.toHaveProperty('published');
    await s.save({ ...args, revision: 2, action: 'publish' });
    expect(p.update.mock.calls[1][0]).toMatchObject({
      where: { id: 'about', revision: 2 },
      data: { liveSlug: 'moi', published: content },
    });
  });
  it('rejects stale and duplicate writes', async () => {
    const { p, s } = setup();
    const args = pageInput.parse({
      id: 'about',
      revision: 1,
      content: draft,
      action: 'publish',
    });
    p.update.mockRejectedValue({ code: 'P2025' });
    await expect(s.save(args)).rejects.toMatchObject({ status: 409 });
    p.findFirst.mockResolvedValue({ id: 'terms' });
    await expect(s.save(args)).rejects.toMatchObject({ status: 409 });
  });
  it('does not expose drafts', async () => {
    const { p, s } = setup();
    p.findMany.mockResolvedValue([
      { id: 'about', published: draft, draft: { title: 'private' } },
    ]);
    expect(await s.footer()).toEqual([
      { id: 'about', slug: draft.slug, title: draft.title },
    ]);
    expect(p.findMany.mock.calls[0][0].where.published).toEqual({
      path: ['footer'],
      equals: true,
    });
    await expect(s.read('missing')).rejects.toMatchObject({ status: 404 });
  });
  it('rejects unsafe paths', () => {
    expect(
      pageInput.safeParse({
        action: 'draft',
        revision: 0,
        content: { ...draft, slug: '../admin' },
      }).success,
    ).toBe(false);
  });
});

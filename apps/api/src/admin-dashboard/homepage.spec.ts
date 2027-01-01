import { describe, it, expect, vi } from 'vitest';
import { HomepageController, homepageSchema } from './homepage.controller.js';
import type { PrismaService } from '../prisma/prisma.service.js';
function input() {
  return {
    action: 'draft' as const,
    revision: 2,
    content: {
      banners: [
        {
          name: 'A',
          tag: '',
          title: 'B',
          accent: '',
          desc: '',
          cta: 'C',
          url: '/courses',
          img: '/home/campus.webp',
          on: true,
        },
      ],
      areas: ['media', 'cards', 'grid', 'book', 'test', 'bolt'].map((sym) => ({
        sym,
        title: 'Title',
        on: true,
        items: 'a',
        url: '/courses',
        desc: '',
      })),
    },
  };
}
function setup(count = 1) {
  const homepage = {
    updateMany: vi.fn().mockResolvedValue({ count }),
    findUniqueOrThrow: vi.fn(),
  };
  return {
    homepage,
    ctrl: new HomepageController({ homepage } as unknown as PrismaService),
  };
}
describe('Homepage', () => {
  it('keeps drafts private and publishes the ordered sections atomically', async () => {
    const { ctrl, homepage } = setup();
    const d = homepageSchema.parse(input());
    await ctrl.save(d);
    expect(homepage.updateMany.mock.calls[0][0].data).not.toHaveProperty(
      'published',
    );
    await ctrl.save({ ...d, action: 'publish', revision: 3 });
    expect(homepage.updateMany).toHaveBeenLastCalledWith({
      where: { id: 1, revision: 3 },
      data: {
        draft: d.content,
        published: d.content,
        revision: { increment: 1 },
      },
    });
    ctrl.publicPage();
    expect(homepage.findUniqueOrThrow).toHaveBeenCalledWith({
      where: { id: 1 },
      select: { published: true },
    });
  });
  it('rejects stale versions', async () => {
    await expect(
      setup(0).ctrl.save(homepageSchema.parse(input())),
    ).rejects.toMatchObject({ status: 409 });
  });
  it('rejects duplicate sections, unsafe links and missing active slides', () => {
    const d = input();
    for (const url of ['//external', '/\\external', 'javascript:alert(1)']) {
      d.content.banners[0].url = url;
      expect(homepageSchema.safeParse(d).success).toBe(false);
    }
    const x = input();
    x.content.areas[1] = x.content.areas[0];
    expect(homepageSchema.safeParse(x).success).toBe(false);
    const y = input();
    y.content.banners[0].on = false;
    expect(homepageSchema.safeParse({ ...y, action: 'publish' }).success).toBe(
      false,
    );
  });
});

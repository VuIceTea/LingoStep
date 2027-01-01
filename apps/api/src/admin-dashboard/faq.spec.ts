import { describe, it, expect, vi } from 'vitest';
import { FaqService, faqInput } from './faq.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
function setup() {
  const content = {
    topics: ['A', 'B'],
    rows: ['published', 'hidden', 'draft', 'published'].map((status, i) => ({
      id: String(i),
      topic: i === 1 ? 'B' : 'A',
      question: 'Q',
      answer: 'A',
      status,
    })),
  };
  const faqBoard = {
    findUniqueOrThrow: vi.fn().mockResolvedValue({ revision: 1, content }),
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
  };
  return {
    s: new FaqService({ faqBoard } as unknown as PrismaService),
    faqBoard,
  };
}
describe('FAQ', () => {
  it('only exposes published rows and nonempty topics', async () => {
    const { s } = setup();
    const data = await s.visible();
    expect(data.topics).toEqual(['A']);
    expect(data.rows.map((x) => x.id)).toEqual(['0', '3']);
  });
  it('moves the item to target position', async () => {
    const { s } = setup();
    const result = await s.save({
      action: 'move',
      id: '3',
      target: '0',
      revision: 1,
    });
    expect(result.rows.map((x) => x.id)).toEqual(['3', '0', '1', '2']);
  });
  it('rejects concurrent updates', async () => {
    const { s, faqBoard } = setup();
    faqBoard.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      s.save({ action: 'topic', topic: 'C', revision: 1 }),
    ).rejects.toMatchObject({ status: 409 });
  });
  it('rejects duplicate topics, unknown topics and invalid targets', async () => {
    const { s } = setup();
    await expect(
      s.save({ action: 'topic', topic: 'a', revision: 1 }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      s.save({
        action: 'save',
        topic: 'C',
        question: 'Q',
        answer: 'A',
        status: 'draft',
        revision: 1,
      }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      s.save({ action: 'move', id: '0', target: '99', revision: 1 }),
    ).rejects.toMatchObject({ status: 400 });
    expect(
      faqInput.safeParse({ action: 'topic', topic: '   ', revision: 1 })
        .success,
    ).toBe(false);
  });
});

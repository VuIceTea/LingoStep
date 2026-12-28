import { describe, it, expect, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { MessagesService } from './messages.service.js';
import {
  libraryQuery,
  typingSchema,
  sendSchema,
  historyQuery,
  readSchema,
} from './dto/messages.dto.js';

function setup() {
  const tx = {
    user: {
      count: vi.fn().mockResolvedValue(2),
      findFirst: vi.fn().mockResolvedValue({ share_matching: true }),
    },
    lesson: { findFirst: vi.fn().mockResolvedValue(null) },
    directMessage: {
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn().mockResolvedValue({ id: 7n }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    $executeRaw: vi.fn(),
    $queryRaw: vi
      .fn()
      .mockResolvedValue([{ allowed: true, restricted: false, silent: false }]),
  };
  const db = { ...tx, $transaction: (cb: (t: typeof tx) => unknown) => cb(tx) };
  return { tx, svc: new MessagesService(db as never, {} as never) };
}
describe('direct messages', () => {
  it('validates text, attachments and cursors', () => {
    expect(sendSchema.parse({ body: ' Hi ' })).toEqual({ body: 'Hi' });
    for (const value of [
      { body: '  ' },
      { body: 'x'.repeat(2001) },
      { body: 'x', sender_id: 'other' },
      { body: 'x', lesson: crypto.randomUUID() },
    ])
      expect(sendSchema.safeParse(value).success).toBe(false);
    expect(
      historyQuery.safeParse({ before: '9223372036854775808' }).success,
    ).toBe(false);
    expect(readSchema.safeParse({ through: '0' }).success).toBe(false);
  });
  it('rejects self and hidden profiles', async () => {
    const { svc, tx } = setup();
    await expect(svc.send('a', 'a', { body: 'test' })).rejects.toThrow(
      NotFoundException,
    );
    tx.user.findFirst.mockResolvedValueOnce({}).mockResolvedValueOnce(null);
    await expect(svc.send('a', 'b', { body: 'test' })).rejects.toThrow(
      NotFoundException,
    );
    expect(tx.directMessage.create).not.toHaveBeenCalled();
  });
  it('rejects unshared lessons and unavailable enrollments', async () => {
    const { svc, tx } = setup();
    tx.user.findFirst.mockResolvedValueOnce({ share_matching: false });
    await expect(svc.send('a', 'b', { lesson: 'lesson' })).rejects.toThrow(
      NotFoundException,
    );
    expect(tx.lesson.findFirst).not.toHaveBeenCalled();
    await expect(svc.send('a', 'b', { lesson: 'lesson' })).rejects.toThrow(
      NotFoundException,
    );
    expect(tx.directMessage.create).not.toHaveBeenCalled();
  });
  it('notifies both participants without content', async () => {
    const { svc, tx } = setup();
    expect(await svc.send('a', 'b', { body: 'private' })).toEqual({ id: '7' });
    expect(tx.$executeRaw).toHaveBeenCalledWith(
      expect.anything(),
      'a',
      'b:incoming:a:7',
    );
  });
  it('restricts page to both participants', async () => {
    const { svc, tx } = setup();
    await svc.history('a', 'b', '8');
    expect(tx.directMessage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { sender_id: 'a', recipient_id: 'b', sender_hidden: false },
            { sender_id: 'b', recipient_id: 'a', recipient_hidden: false },
          ],
          id: { lt: 8n },
        },
      }),
    );
  });
  it('marks only incoming messages through the cursor and skips duplicate receipts', async () => {
    const { svc, tx } = setup();
    await svc.read('a', 'b', '9');
    expect(tx.directMessage.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          sender_id: 'b',
          recipient_id: 'a',
          recipient_hidden: false,
          recalled_at: null,
          read_at: null,
          id: { lte: 9n },
        },
      }),
    );
    tx.directMessage.updateMany.mockResolvedValueOnce({ count: 0 });
    await svc.read('a', 'b', '9');
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
  });
});

it('reports all unread messages but only the five most recent senders', async () => {
  const { svc, tx } = setup();
  tx.$queryRaw.mockResolvedValue(
    Array.from({ length: 6 }, (_, i) => ({ id: String(i), count: i + 1 })),
  );
  const r = await svc.unread('a');
  expect(r.total).toBe(21);
  expect(r.items).toHaveLength(5);
});
it('does not send a draft or allow a forged sender', async () => {
  const { svc, tx } = setup();
  expect(typingSchema.safeParse({ active: true, body: 'draft' }).success).toBe(
    false,
  );
  expect(typingSchema.safeParse({ active: true, sender: 'b' }).success).toBe(
    false,
  );
  await svc.typing('a', 'b', true);
  await svc.typing('a', 'b', false);
  expect(tx.$executeRaw).toHaveBeenNthCalledWith(
    1,
    expect.anything(),
    'b:typing:a',
  );
  expect(tx.$executeRaw).toHaveBeenNthCalledWith(
    2,
    expect.anything(),
    'b:idle:a',
  );
  expect(tx.directMessage.create).not.toHaveBeenCalled();
});
it('requires two distinct public students for typing', async () => {
  const { svc, tx } = setup();
  tx.user.count.mockResolvedValue(1);
  await expect(svc.typing('a', 'a', true)).rejects.toThrow(NotFoundException);
  await expect(svc.typing('a', 'b', true)).rejects.toThrow(NotFoundException);
  expect(tx.$executeRaw).not.toHaveBeenCalled();
});

it('validates library tabs, keyword limits and pages', () => {
  for (const args of [
    { kind: 'all' },
    { kind: 'images', page: 0 },
    { kind: 'search', q: 'x'.repeat(101) },
  ])
    expect(libraryQuery.safeParse(args).success).toBe(false);
});
it('normalizes Vietnamese accents and returns 12 results with a next page', async () => {
  const { svc, tx } = setup();
  tx.$queryRaw.mockResolvedValue(
    Array.from({ length: 13 }, (_, i) => ({ id: String(i), body: 'Ôn tập' })),
  );
  const result = await svc.library('a', 'b', {
    kind: 'search',
    page: 2,
    q: 'Đề Ôn tập',
  });
  expect(result.items).toHaveLength(12);
  expect(result.more).toBe(true);
  expect(
    tx.$queryRaw.mock.calls[0].flatMap((arg) =>
      Array.isArray(arg?.values) ? arg.values : [],
    ),
  ).toContain('de on tap');
});
it('does not search an unavailable conversation', async () => {
  const { svc, tx } = setup();
  tx.user.findFirst.mockResolvedValueOnce(null);
  await expect(
    svc.library('a', 'b', { kind: 'files', page: 1, q: '' }),
  ).rejects.toThrow(NotFoundException);
  expect(tx.$queryRaw).not.toHaveBeenCalled();
});

import { describe, it, expect, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { MessagesService } from './messages.service.js';
import { sendSchema, historyQuery, readSchema } from './dto/messages.dto.js';

function setup() {
  const tx = {
    user: { findFirst: vi.fn().mockResolvedValue({ share_matching: true }) },
    lesson: { findFirst: vi.fn().mockResolvedValue(null) },
    directMessage: {
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn().mockResolvedValue({ id: 7n }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    $executeRaw: vi.fn(),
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
    expect(tx.$executeRaw).toHaveBeenCalledWith(expect.anything(), 'a', 'b');
  });
  it('restricts page to both participants', async () => {
    const { svc, tx } = setup();
    await svc.history('a', 'b', '8');
    expect(tx.directMessage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { sender_id: 'a', recipient_id: 'b' },
            { sender_id: 'b', recipient_id: 'a' },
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

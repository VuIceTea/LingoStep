import { expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { MessageActionsService } from './message-actions.service.js';
import { actionSchema } from './dto/messages.dto.js';
import { replyTarget } from './messages.service.js';

function setup(sender = 'a') {
  const tx = {
    directMessage: {
      findFirst: vi
        .fn()
        .mockResolvedValue({ sender_id: sender, file_key: 'key' }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    $queryRaw: vi
      .fn()
      .mockResolvedValue([{ allowed: true, restricted: false }]),
    $executeRaw: vi.fn(),
  };
  const db = { $transaction: (fn: (value: typeof tx) => unknown) => fn(tx) };
  const removeFile = vi.fn();
  return {
    tx,
    removeFile,
    svc: new MessageActionsService(
      db as never,
      { peer: vi.fn() } as never,
      { removeFile } as never,
    ),
  };
}
it('validates allowed reactions and rejects forged senders', () => {
  expect(
    actionSchema.safeParse({ action: 'react', id: '1', emoji: '❤️' }).success,
  ).toBe(true);
  expect(
    actionSchema.safeParse({ action: 'react', id: '1', emoji: 'other' })
      .success,
  ).toBe(false);
  expect(
    actionSchema.safeParse({ action: 'recall', id: '1', sender_id: 'a' })
      .success,
  ).toBe(false);
});
it('restricts reply lookup to visible messages in this conversation', async () => {
  const { tx } = setup();
  tx.directMessage.findFirst.mockResolvedValue(null);
  await expect(replyTarget(tx as never, 'a', 'b', '1')).rejects.toThrow(
    NotFoundException,
  );
  expect(tx.directMessage.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {
        id: 1n,
        recalled_at: null,
        OR: [
          { sender_id: 'a', recipient_id: 'b', sender_hidden: false },
          { sender_id: 'b', recipient_id: 'a', recipient_hidden: false },
        ],
      },
    }),
  );
});
it('updates only the caller reaction, including removal', async () => {
  const { svc, tx } = setup('b');
  for (const emoji of ['👍', null] as const) {
    await svc.apply('a', 'b', { id: '1', action: 'react', emoji });
    expect(tx.directMessage.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: { recipient_reaction: emoji } }),
    );
  }
});
it('only the sender can recall', async () => {
  const { svc, tx } = setup('b');
  await expect(
    svc.apply('a', 'b', { id: '1', action: 'recall' }),
  ).rejects.toThrow(NotFoundException);
  expect(tx.directMessage.updateMany).not.toHaveBeenCalled();
});
it('clears the original and removes stored media after recall', async () => {
  const { svc, tx, removeFile } = setup();
  await svc.apply('a', 'b', { id: '1', action: 'recall' });
  expect(tx.directMessage.updateMany).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        body: null,
        file_key: null,
        reply_id: null,
        lesson_id: null,
        recalled_at: expect.any(Date),
      }),
    }),
  );
  expect(removeFile).toHaveBeenCalledWith('key');
});
it('hides only for this recipient and preserves shared media', async () => {
  const { svc, tx, removeFile } = setup('b');
  await svc.apply('a', 'b', { id: '1', action: 'hide' });
  expect(tx.directMessage.updateMany).toHaveBeenCalledWith(
    expect.objectContaining({ data: { recipient_hidden: true } }),
  );
  expect(removeFile).not.toHaveBeenCalled();
  expect(tx.$executeRaw).toHaveBeenCalledWith(expect.anything(), 'a');
});

it('pins and unpins a received message for both participants', async () => {
  const { svc, tx } = setup('b');
  for (const active of [true, false]) {
    await svc.apply('a', 'b', { id: '1', action: 'pin', active });
    expect(tx.directMessage.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: { pinned_at: active ? expect.any(Date) : null },
      }),
    );
    expect(tx.$executeRaw).toHaveBeenLastCalledWith(
      expect.anything(),
      'a',
      'b',
    );
  }
});
it('rejects hidden or recalled targets and malformed pin requests', async () => {
  const { svc, tx } = setup();
  tx.directMessage.findFirst.mockResolvedValue(null);
  await expect(
    svc.apply('a', 'b', { id: '2', action: 'pin', active: true }),
  ).rejects.toThrow(NotFoundException);
  expect(tx.directMessage.updateMany).not.toHaveBeenCalled();
  expect(
    actionSchema.safeParse({ id: '2', action: 'pin', active: 'true' }).success,
  ).toBe(false);
});

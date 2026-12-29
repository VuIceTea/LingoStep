import { describe, it, expect, vi } from 'vitest';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { GroupsService } from './groups.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { history, command, send } from './dto/groups.dto.js';
function fixture(role: string | null) {
  const tx = {
    studyResponse: { deleteMany: vi.fn() },
    $queryRaw: vi.fn(),
    $executeRaw: vi.fn(),
    studyGroupMessage: { findFirst: vi.fn().mockResolvedValue(null) },
    studyGroupMember: {
      findUnique: vi
        .fn()
        .mockResolvedValueOnce(role ? { role } : null)
        .mockResolvedValue({ role: 'member' }),
      delete: vi.fn(),
      update: vi.fn(),
    },
  };
  const service = new GroupsService(
    {
      $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
    } as unknown as PrismaService,
    {} as import('../lessons/message-files.service.js').MessageFilesService,
  );
  return { service, tx };
}
describe('Study groups', () => {
  it.each([
    { action: 'vote', choice: 0, id: '1' },
    { action: 'remind', minutes: 5, id: '1' },
  ] as const)('checks group access for $action', async (c) => {
    await expect(
      fixture('invited').service.command('me', 'group', c),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      fixture('member').service.command('me', 'group', c),
    ).rejects.toThrow(NotFoundException);
  });
  it('rejects duplicate poll labels and forged links', () => {
    expect(
      command.safeParse({
        action: 'study',
        study: { kind: 'poll', title: 'test', choices: ['A', ' a '] },
      }).success,
    ).toBe(false);
    expect(
      command.safeParse({
        action: 'study',
        study: { kind: 'course', resource: 'https://test.invalid' },
      }).success,
    ).toBe(false);
  });

  it.each([
    { action: 'typing', active: true },
    { action: 'mute', active: true },
    { action: 'read', through: '1' },
  ] as const)('rejects pending member $action', async (c) => {
    await expect(
      fixture('invited').service.command('me', 'group', c),
    ).rejects.toThrow(ForbiddenException);
  });
  it('rejects a read cursor from another group', async () => {
    await expect(
      fixture('member').service.command('me', 'group', {
        action: 'read',
        through: '13',
      }),
    ).rejects.toThrow(NotFoundException);
  });
  it('validates mention IDs and notification changes', () => {
    expect(send.safeParse({ body: 'test', mentions: ['abc'] }).success).toBe(
      false,
    );
    expect(command.safeParse({ action: 'mute', active: 'false' }).success).toBe(
      false,
    );
  });

  it.each(['pin', 'unpin', 'recall'] as const)(
    'denies unauthorized %s',
    async (action) => {
      const { service, tx } = fixture('member');
      tx.studyGroupMessage.findFirst.mockResolvedValueOnce({
        sender_id: 'someone',
      });
      await expect(
        service.command('me', 'group', { action, id: '10' }),
      ).rejects.toThrow(ForbiddenException);
    },
  );
  it.each(['hide', 'pin', 'recall'] as const)(
    'rejects out of group %s',
    async (action) => {
      const { service } = fixture('owner');
      await expect(
        service.command('me', 'group', { action, id: '12' }),
      ).rejects.toThrow(NotFoundException);
    },
  );

  it('rejects replies outside the group', async () => {
    const { service, tx } = fixture('member');
    await expect(service.send('me', 'group', 'hello', '42')).rejects.toThrow(
      NotFoundException,
    );
    expect(tx.studyGroupMessage.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          group_id: 'group',
          id: 42n,
          recalled_at: null,
          hidden: { none: { user_id: 'me' } },
        },
      }),
    );
  });
  it('rejects reactions outside the group', async () => {
    const { service, tx } = fixture('member');
    await expect(
      service.command('me', 'group', {
        action: 'react',
        id: '42',
        emoji: '👍',
      }),
    ).rejects.toThrow(NotFoundException);
    expect(tx.studyGroupMessage.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          group_id: 'group',
          id: 42n,
          recalled_at: null,
          hidden: { none: { user_id: 'me' } },
        },
      }),
    );
  });
  it('denies upload before accepting an invitation', async () => {
    await expect(
      fixture('invited').service.upload('me', 'group'),
    ).rejects.toThrow(ForbiddenException);
  });
  it('only allows supported reactions and valid reply IDs', () => {
    expect(
      command.safeParse({ action: 'react', id: '1', emoji: 'invalid' }).success,
    ).toBe(false);
    expect(send.safeParse({ body: 'reply', reply: '0' }).success).toBe(false);
  });
  it.each(['invited', null])(
    'denies history and sending for %s',
    async (role) => {
      await expect(
        fixture(role).service.history('me', 'group'),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        fixture(role).service.send('me', 'group', 'hello'),
      ).rejects.toThrow(ForbiddenException);
    },
  );
  it.each(['member', 'admin', 'invited'])(
    'prevents ownership changes by %s',
    async (role) => {
      await expect(
        fixture(role).service.command('me', 'group', {
          action: 'transfer',
          user: 'other',
        }),
      ).rejects.toThrow(ForbiddenException);
    },
  );
  it('requires owner to transfer or dissolve before leaving', async () => {
    await expect(
      fixture('owner').service.command('me', 'group', { action: 'leave' }),
    ).rejects.toThrow(ForbiddenException);
  });
  it('signals both remaining and removed participants', async () => {
    const { service, tx } = fixture('admin');
    await service.command('me', 'group', { action: 'remove', user: 'other' });
    expect(tx.studyGroupMember.delete).toHaveBeenCalledOnce();
    expect(tx.$executeRaw).toHaveBeenCalledTimes(2);
  });
  it('rejects malformed cursors, empty messages and injected roles', () => {
    for (const before of ['bad', '0', '9223372036854775808'])
      expect(history.safeParse({ before }).success).toBe(false);
    expect(send.safeParse({ body: ' ' }).success).toBe(false);
    expect(command.safeParse({ action: 'accept', role: 'owner' }).success).toBe(
      false,
    );
  });
});

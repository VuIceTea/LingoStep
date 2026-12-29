import { describe, it, expect, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { GroupsService } from './groups.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { history, command, send } from './dto/groups.dto.js';
function fixture(role: string | null) {
  const tx = {
    $queryRaw: vi.fn(),
    $executeRaw: vi.fn(),
    studyGroupMember: {
      findUnique: vi
        .fn()
        .mockResolvedValueOnce(role ? { role } : null)
        .mockResolvedValue({ role: 'member' }),
      delete: vi.fn(),
      update: vi.fn(),
    },
  };
  const service = new GroupsService({
    $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService);
  return { service, tx };
}
describe('Study groups', () => {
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

import { expect, it, vi } from 'vitest';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ChatSafetyService, requireDelivery } from './chat-safety.service.js';
import {
  policySchema,
  preferenceSchema,
  reportSchema,
} from './dto/chat-safety.dto.js';

it('rejects unknown privacy modes and forged identity fields', () => {
  expect(policySchema.safeParse({ policy: 'friends' }).success).toBe(false);
  expect(
    preferenceSchema.safeParse({ kind: 'blocked', active: 'false' }).success,
  ).toBe(false);
  expect(
    reportSchema.safeParse({ reason: 'spam', details: '   ' }).success,
  ).toBe(false);
  expect(
    reportSchema.safeParse({
      reason: 'spam',
      details: 'test',
      reporter_id: 'fake',
    }).success,
  ).toBe(false);
});
it.each([
  { allowed: true, restricted: true },
  { allowed: false, restricted: false },
])('rejects blocked or denied senders', async (row) => {
  await expect(
    requireDelivery(
      { $queryRaw: vi.fn().mockResolvedValue([row]) } as never,
      'a',
      'b',
    ),
  ).rejects.toThrow(ForbiddenException);
});
it('delivers muted messages without incoming alerts', async () => {
  expect(
    await requireDelivery(
      {
        $queryRaw: vi
          .fn()
          .mockResolvedValue([
            { allowed: true, restricted: false, silent: true },
          ]),
      } as never,
      'a',
      'b',
    ),
  ).toBe(true);
});
it('rejects a self block or self report', async () => {
  const svc = new ChatSafetyService({} as never);
  await expect(
    svc.preference('a', 'a', { kind: 'blocked', active: true }),
  ).rejects.toThrow(NotFoundException);
  await expect(
    svc.report('a', 'a', { reason: 'spam', details: 'test' }),
  ).rejects.toThrow(NotFoundException);
});
it('restricts evidence to received visible messages', async () => {
  const findFirst = vi.fn().mockResolvedValue(null);
  const svc = new ChatSafetyService({ directMessage: { findFirst } } as never);
  await expect(
    svc.report('a', 'b', { message: '1', reason: 'fraud', details: 'test' }),
  ).rejects.toThrow(NotFoundException);
  expect(findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {
        id: 1n,
        recipient_id: 'a',
        sender_id: 'b',
        recipient_hidden: false,
        recalled_at: null,
      },
    }),
  );
});
it('rejects a duplicate pending report', async () => {
  const svc = new ChatSafetyService({
    user: { findFirst: vi.fn().mockResolvedValue({ id: 'b' }) },
    chatReport: { createMany: vi.fn().mockResolvedValue({ count: 0 }) },
  } as never);
  await expect(
    svc.report('a', 'b', { reason: 'spam', details: 'test' }),
  ).rejects.toThrow(ConflictException);
});
it('limits reviews to pending reports from other parties', async () => {
  const updateMany = vi.fn().mockResolvedValue({ count: 1 });
  const svc = new ChatSafetyService({ chatReport: { updateMany } } as never);
  await svc.review('admin', 'id', { status: 'resolved' });
  expect(updateMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {
        id: 'id',
        status: 'pending',
        NOT: [{ reporter_id: 'admin' }, { subject_id: 'admin' }],
      },
    }),
  );
});

import { beforeEach, expect, it, vi } from 'vitest';
import { PushDeliveryService } from './push-delivery.service.js';
import { sendPush } from './push-transports.js';
import type { PrismaService } from '../prisma/prisma.service.js';

vi.mock('./push-transports.js', () => ({
  sendPush: vi.fn(),
  checkExpoReceipt: vi.fn(),
}));
beforeEach(() => vi.clearAllMocks());

function setup(type: string, read = false) {
  const notification = {
    id: 'notice',
    user_id: 'learner',
    title: 'Title',
    body: 'Body',
    type,
    read_at: read ? new Date() : null,
  };
  const db = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'notice' }]),
    notification: {
      findMany: vi.fn().mockResolvedValue([notification]),
      updateMany: vi.fn(),
    },
    notificationPreference: {
      findUnique: vi.fn().mockResolvedValue({ flashcard_reminders: false }),
    },
    pushDevice: { findMany: vi.fn().mockResolvedValue([{ id: 'phone' }]) },
    pushDelivery: {
      createMany: vi.fn().mockResolvedValue({ count: 1 }),
      findUnique: vi.fn().mockResolvedValue({
        notification,
        device: { provider: 'expo', destination: {} },
        created_at: new Date(),
      }),
      updateMany: vi.fn(),
    },
  };
  const prisma = {
    ...db,
    $transaction: (run: (tx: typeof db) => unknown) => run(db),
  };
  return new PushDeliveryService(prisma as unknown as PrismaService);
}

it.each([
  'course_enrolled',
  'course_update',
  'test_submitted',
  'test_result',
  'credential_issued',
  'credential_revoked',
])(
  'preserves the %s event type even when flashcard reminders are off',
  async (type) => {
    vi.mocked(sendPush).mockResolvedValue({ receiptId: null });
    const service = setup(type);
    expect(await service.enqueue()).toBe(1);
    await service.processOne();
    expect(sendPush).toHaveBeenCalledWith(
      'expo',
      {},
      expect.objectContaining({ type, notificationId: 'notice' }),
    );
  },
);
it('skips disabled reminders and notifications already read', async () => {
  for (const service of [
    setup('flashcards_due'),
    setup('course_update', true),
  ]) {
    expect(await service.enqueue()).toBe(0);
    await service.processOne();
  }
  expect(sendPush).not.toHaveBeenCalled();
});

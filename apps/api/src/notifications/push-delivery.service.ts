import { pushAllowed } from './notification-channels.js';
import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { checkExpoReceipt, PushFailure, sendPush } from './push-transports.js';

@Injectable()
export class PushDeliveryService {
  constructor(private readonly prisma: PrismaService) {}
  async enqueue(now = new Date()) {
    const cutoff = new Date(now.getTime() - 86400000);
    // Never send old reminders when push is enabled later.
    await this.prisma.notification.updateMany({
      where: { push_enqueued_at: null, created_at: { lt: cutoff } }, data: { push_enqueued_at: now },
    });
    return this.prisma.$transaction(async tx => {
      const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM notifications
        WHERE type IN ('flashcards_due','flashcards_streak','flashcard_badge','course_enrolled','course_update','test_submitted',
          'test_result','credential_issued','credential_revoked') AND push_enqueued_at IS NULL AND created_at >= ${cutoff}
        ORDER BY created_at, id LIMIT 50 FOR UPDATE SKIP LOCKED`;
      if (!locked.length) return 0;
      const notifications = await tx.notification.findMany({ where: { id: { in: locked.map(n => n.id) } } });
      let count = 0;
      for (const n of notifications) {
        const pref = await tx.notificationPreference.findUnique({ where: { user_id: n.user_id } });
        if ((n.type === 'flashcards_due' && pref?.flashcard_reminders === false) || n.read_at) continue;
        const registered = await tx.pushDevice.findMany({
          where: { user_id: n.user_id, disabled_at: null }, select: { id: true, provider:true },
        });
        const devices=registered.filter(device=>pushAllowed(n,device.provider,pref));
        if (devices.length) {
          const result = await tx.pushDelivery.createMany({ data: devices.map(d => ({
            notification_id: n.id, device_id: d.id, next_attempt_at: now,
          })), skipDuplicates: true });
          count += result.count;
        }
      }
      await tx.notification.updateMany({ where: { id: { in: locked.map(n => n.id) } }, data: { push_enqueued_at: now } });
      return count;
    });
  }
  async processOne(now = new Date()) {
    const token = randomUUID();
    const leaseUntil = new Date(now.getTime() + 120000);
    const claimed = await this.prisma.$queryRaw<{ id: string }[]>`UPDATE push_deliveries
      SET lease_token = ${token}::uuid, lease_until = ${leaseUntil}
      WHERE id = (SELECT id FROM push_deliveries
        WHERE status IN ('pending', 'retry', 'awaiting_receipt') AND next_attempt_at <= ${now}
        AND (lease_until IS NULL OR lease_until <= ${now})
        ORDER BY next_attempt_at, id LIMIT 1 FOR UPDATE SKIP LOCKED)
      RETURNING id`;
    if (!claimed.length) return false;
    const id = claimed[0].id;
    const job = await this.prisma.pushDelivery.findUnique({ where: { id }, include: { device: true, notification: true } });
    if (!job) return true;
    const finish = async (data: {
      status: string; next_attempt_at?: Date; attempts?: number; expo_receipt_id?: string;
      last_error_code?: string | null; sent_at?: Date;
    }) => this.prisma.pushDelivery.updateMany({
      where: { id, lease_token: token }, data: { ...data, lease_token: null, lease_until: null },
    });
    const pref = await this.prisma.notificationPreference.findUnique({ where: { user_id: job.notification.user_id } });
    if (job.device.disabled_at || (job.notification.read_at && job.notification.type !== 'admin_campaign') ||
      !pushAllowed(job.notification,job.device.provider,pref) ||
      now.getTime() - job.created_at.getTime() >= 86400000) {
      await finish({ status: 'cancelled', last_error_code: 'expired_or_disabled' }); return true;
    }
    const polling = job.status === 'awaiting_receipt';
    try {
      if (polling) {
        if (!job.expo_receipt_id) throw new PushFailure('permanent', 'missing_receipt');
        await checkExpoReceipt(job.expo_receipt_id);
        await finish({ status: 'sent', sent_at: now, last_error_code: null });
      } else {
        const out = await sendPush(job.device.provider, job.device.destination, {
          title: job.notification.title, body: job.notification.body, notificationId: job.notification.id,
          type: job.notification.type,
        });
        if (out.receiptId) await finish({ status: 'awaiting_receipt', expo_receipt_id: out.receiptId,
          attempts: job.attempts + 1, next_attempt_at: new Date(now.getTime() + 900000), last_error_code: null });
        else await finish({ status: 'sent', attempts: job.attempts + 1, sent_at: now, last_error_code: null });
      }
    } catch (error) {
      const failure = error instanceof PushFailure ? error : new PushFailure('retry', 'delivery_error');
      const attempts = job.attempts + (polling || failure.kind === 'deferred' ? 0 : 1);
      if (failure.kind === 'invalid') {
        const updated = await finish({ status: 'invalid', attempts, last_error_code: failure.code });
        if (updated.count) await this.prisma.pushDevice.updateMany({
          where: { id: job.device_id, destination_hash: job.device.destination_hash }, data: { disabled_at: now },
        });
      } else if (failure.kind === 'permanent' || (!polling && attempts >= 5)) {
        await finish({ status: 'failed', attempts, last_error_code: failure.code });
      } else {
        const delay = polling ? 900000 : failure.kind === 'deferred' ? 300000 : Math.min(3600000, 60000 * 2 ** attempts);
        await finish({ status: polling ? 'awaiting_receipt' : 'retry', attempts,
          next_attempt_at: new Date(now.getTime() + delay), last_error_code: failure.code });
      }
    }
    return true;
  }
}

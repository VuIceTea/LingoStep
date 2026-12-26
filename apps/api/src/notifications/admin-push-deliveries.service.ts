import { pushAllowed } from './notification-channels.js';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { DeliveryQuery, RetryDeliveryDto } from './dto/admin-push-deliveries.dto.js';

const fields = {
  id: true, status: true, attempts: true, next_attempt_at: true, last_error_code: true,
  sent_at: true, created_at: true,
  notification: { select: { id: true, user_id: true, type: true, created_at: true, read_at: true } },
  device: { select: { id: true, platform: true, provider: true, disabled_at: true } },
} as const;
@Injectable()
export class AdminPushDeliveriesService {
  constructor(private readonly prisma: PrismaService) {}
  list(query: DeliveryQuery) {
    const where: Prisma.PushDeliveryWhereInput = {
      ...(query.status && { status: query.status }),
      ...(query.notificationId && { notification_id: query.notificationId }),
      ...(query.userId && { notification: { user_id: query.userId } }),
    };
    return this.prisma.$transaction(async tx => {
      const [items, total] = await Promise.all([
        tx.pushDelivery.findMany({ where, select: fields, orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
          skip: (query.page - 1) * query.limit, take: query.limit }),
        tx.pushDelivery.count({ where }),
      ]);
      return { page: query.page, limit: query.limit, total, items };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }
  stats() {
    return this.prisma.pushDelivery.groupBy({ by: ['status'], _count: { _all: true } });
  }
  async get(id: string) {
    const delivery = await this.prisma.pushDelivery.findUnique({
      where: { id }, select: { ...fields, manual_retries: {
        orderBy: { created_at: 'desc' }, take: 100,
        select: { id: true, actor_id: true, reason: true, previous_attempts: true, previous_error: true, created_at: true },
      } },
    });
    if (!delivery) throw new NotFoundException('Không tìm thấy lượt gửi.');
    return delivery;
  }
  retry(actorId: string, id: string, dto: RetryDeliveryDto) {
    return this.prisma.$transaction(async tx => {
      const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM push_deliveries WHERE id = ${id}::uuid FOR UPDATE`;
      if (!locked.length) throw new NotFoundException('Không tìm thấy lượt gửi.');
      const job = await tx.pushDelivery.findUnique({ where: { id }, include: { device: true, notification: true } });
      if (!job) throw new NotFoundException('Không tìm thấy lượt gửi.');
      const pref = await tx.notificationPreference.findUnique({ where: { user_id: job.notification.user_id } });
      const now = new Date();
      if (job.status !== 'failed' || job.device.disabled_at || job.notification.read_at ||
        !pushAllowed(job.notification,job.device.provider,pref) || now.getTime() - job.created_at.getTime() >= 86400000)
        throw new ConflictException('Lượt gửi không còn đủ điều kiện thử lại.');
      await tx.pushDeliveryRetry.create({ data: {
        delivery_id: id, actor_id: actorId, reason: dto.reason,
        previous_attempts: job.attempts, previous_error: job.last_error_code,
      } });
      return tx.pushDelivery.update({ where: { id }, data: {
        status: 'retry', attempts: 0, last_error_code: null, expo_receipt_id: null,
        lease_token: null, lease_until: null, next_attempt_at: now,
      }, select: fields });
    });
  }
}

import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { NotificationQuery } from './notifications.dto.js';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}
  async generateFlashcardReminders(now = new Date()) {
    const day = now.toISOString().slice(0, 10);
    const due = await this.prisma.flashCard.groupBy({
      by: ['user_id'], where: { due_at: { lte: now } }, _count: { _all: true },
    });
    let created = 0;
    for (let i = 0; i < due.length; i += 500) {
      const batch = due.slice(i, i + 500).map(row => ({
        user_id: row.user_id, type: 'flashcards_due', day_key: day,
        title: 'Đến hạn ôn flashcard', body: 'Bạn có thẻ ghi nhớ cần ôn hôm nay.',
        data: { due_count_at_creation: row._count._all }, created_at: now,
      }));
      const result = await this.prisma.notification.createMany({ data: batch, skipDuplicates: true });
      created += result.count;
    }
    return created;
  }
  list(userId: string, query: NotificationQuery) {
    return this.prisma.$transaction(async tx => {
      const where = { user_id: userId, ...(query.unreadOnly && { read_at: null }) };
      const [items, total, unread] = await Promise.all([
        tx.notification.findMany({ where, orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
          skip: (query.page - 1) * query.limit, take: query.limit }),
        tx.notification.count({ where }),
        tx.notification.count({ where: { user_id: userId, read_at: null } }),
      ]);
      return { page: query.page, limit: query.limit, total, unread, items };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }
  markRead(userId: string, id: string) {
    return this.prisma.$transaction(async tx => {
      await tx.notification.updateMany({ where: { id, user_id: userId, read_at: null }, data: { read_at: new Date() } });
      const item = await tx.notification.findFirst({ where: { id, user_id: userId } });
      if (!item) throw new NotFoundException('Không tìm thấy thông báo.');
      return item;
    });
  }
  async markAllRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { user_id: userId, read_at: null }, data: { read_at: new Date() },
    });
    return { updated: result.count };
  }
}

import { channelsFor, muted } from './notification-channels.js';
import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  type UpdateNotificationSettingsDto,
} from './dto/notification-settings.dto.js';
import { reminderLocalTime } from './reminder-local-time.js';
import type { NotificationQuery } from './dto/notifications.dto.js';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}
  async settings(userId: string) {
    const p = await this.prisma.notificationPreference.findUnique({
      where: { user_id: userId },
    });
    return p
      ? {
          channels: channelsFor(p),
          enabled: p.flashcard_reminders,
          timeZone: p.time_zone,
          reminderTime: p.reminder_time,
        }
      : { ...DEFAULT_NOTIFICATION_SETTINGS, channels: channelsFor(null) };
  }
  async updateSettings(userId: string, dto: UpdateNotificationSettingsDto) {
    // Older clients only toggle the reminder. Restore Flashcard channels
    // without changing other groups if both had previously been muted.
    const previous =
      dto.enabled && !dto.channels
        ? await this.prisma.notificationPreference.findUnique({
            where: { user_id: userId },
          })
        : null;
    const restore =
      previous &&
      previous.muted_in_app.includes('flashcards_due') &&
      previous.muted_web.includes('flashcards_due');
    const data = {
      ...(dto.channels
        ? {
            muted_in_app: muted(dto.channels, 'inApp'),
            muted_web: muted(dto.channels, 'browser'),
            flashcard_reminders:
              dto.channels.flashcards.inApp || dto.channels.flashcards.browser,
          }
        : dto.enabled !== undefined && {
            flashcard_reminders: dto.enabled,
            ...(restore && {
              muted_in_app: previous.muted_in_app.filter(
                (t) => t !== 'flashcards_due',
              ),
              muted_web: previous.muted_web.filter(
                (t) => t !== 'flashcards_due',
              ),
            }),
          }),
      ...(dto.timeZone !== undefined && { time_zone: dto.timeZone }),
      ...(dto.reminderTime !== undefined && {
        reminder_time: dto.reminderTime,
      }),
      updated_at: new Date(),
    };
    const p = await this.prisma.notificationPreference.upsert({
      where: { user_id: userId },
      create: { user_id: userId, ...data },
      update: data,
    });
    return {
      channels: channelsFor(p),
      enabled: p.flashcard_reminders,
      timeZone: p.time_zone,
      reminderTime: p.reminder_time,
    };
  }
  async generateFlashcardReminders(now = new Date()) {
    const due = await this.prisma.flashCard.groupBy({
      by: ['user_id'],
      where: { due_at: { lte: now } },
      _count: { _all: true },
    });
    let created = 0;
    for (let i = 0; i < due.length; i += 500) {
      const rows = due.slice(i, i + 500);
      const prefs = await this.prisma.notificationPreference.findMany({
        where: { user_id: { in: rows.map((r) => r.user_id) } },
      });
      const byUser = new Map(prefs.map((p) => [p.user_id, p]));
      const batch = [];
      for (const row of rows) {
        const pref = byUser.get(row.user_id);
        if (pref && !pref.flashcard_reminders) continue;
        const zone = pref?.time_zone ?? DEFAULT_NOTIFICATION_SETTINGS.timeZone;
        const time =
          pref?.reminder_time ?? DEFAULT_NOTIFICATION_SETTINGS.reminderTime;
        let local;
        try {
          local = reminderLocalTime(now, zone);
        } catch {
          continue;
        } // Ignore invalid legacy settings.
        if (local.time < time) continue;
        batch.push({
          user_id: row.user_id,
          type: 'flashcards_due',
          day_key: local.day,
          title: 'Đến hạn ôn flashcard',
          body: 'Bạn có thẻ ghi nhớ cần ôn hôm nay.',
          data: { due_count_at_creation: row._count._all, time_zone: zone },
          created_at: now,
        });
      }
      if (batch.length) {
        const result = await this.prisma.notification.createMany({
          data: batch,
          skipDuplicates: true,
        });
        created += result.count;
      }
    }
    return created;
  }
  list(userId: string, query: NotificationQuery) {
    return this.prisma.$transaction(
      async (tx) => {
        const where = {
          in_app: true,
          user_id: userId,
          ...(query.unreadOnly && { read_at: null }),
        };
        const [items, total, unread] = await Promise.all([
          tx.notification.findMany({
            where,
            orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
            skip: (query.page - 1) * query.limit,
            take: query.limit,
          }),
          tx.notification.count({ where }),
          tx.notification.count({
            where: { user_id: userId, in_app: true, read_at: null },
          }),
        ]);
        return { page: query.page, limit: query.limit, total, unread, items };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
  markRead(userId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.notification.updateMany({
        where: { id, user_id: userId, in_app: true, read_at: null },
        data: { read_at: new Date() },
      });
      const item = await tx.notification.findFirst({
        where: { id, in_app: true, user_id: userId },
      });
      if (!item) throw new NotFoundException('Không tìm thấy thông báo.');
      return item;
    });
  }
  async markAllRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { user_id: userId, in_app: true, read_at: null },
      data: { read_at: new Date() },
    });
    return { updated: result.count };
  }
}

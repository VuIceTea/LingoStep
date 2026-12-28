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
          streakWarning: p.streak_warning,
          streakTime: p.streak_time,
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
      ...(dto.streakWarning !== undefined && { streak_warning: dto.streakWarning }),
      ...(dto.streakTime !== undefined && { streak_time: dto.streakTime }),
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
      streakWarning: p.streak_warning,
      streakTime: p.streak_time,
      reminderTime: p.reminder_time,
    };
  }
  async generateFlashcardReminders(now = new Date()) {
    const vn = reminderLocalTime(now, 'Asia/Ho_Chi_Minh');
    const today = new Date(vn.day + 'T00:00:00Z');
    const yesterday = new Date(today.getTime() - 86400000);
    const evening = vn.time >= '18:00';
    const candidates = await this.prisma.$queryRaw<{
      user_id: string; due: number; remaining: number; at_risk: boolean;
    }[]>`
      WITH cards AS (
        SELECT user_id, count(*) FILTER (WHERE due_at <= ${now})::int AS due
        FROM flashcards GROUP BY user_id
      ), counts AS (
        SELECT user_id, count(*) FILTER (WHERE day = ${today}::date)::int AS completed,
          count(*) FILTER (WHERE day = ${yesterday}::date)::int AS prior
        FROM flashcard_activity WHERE day BETWEEN ${yesterday}::date AND ${today}::date
        GROUP BY user_id
      )
      SELECT c.user_id, c.due, goals.target - coalesce(a.completed,0) AS remaining,
        coalesce(a.prior,0) >= goals.previous AS at_risk
      FROM cards c LEFT JOIN counts a ON a.user_id=c.user_id
      CROSS JOIN LATERAL (
        SELECT coalesce((SELECT target FROM flashcard_goals WHERE user_id=c.user_id
          AND day<=${today}::date ORDER BY day DESC LIMIT 1),20) AS target,
        coalesce((SELECT target FROM flashcard_goals WHERE user_id=c.user_id
          AND day<=${yesterday}::date ORDER BY day DESC LIMIT 1),20) AS previous
      ) goals
      WHERE coalesce(a.completed,0)<goals.target
        AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.user_id=c.user_id
          AND n.type='flashcards_streak' AND n.day_key=${vn.day})
    `;
    let created = 0;
    for (let i = 0; i < candidates.length; i += 500) {
      const rows = candidates.slice(i, i + 500);
      const prefs = await this.prisma.notificationPreference.findMany({
        where: { user_id: { in: rows.map((r) => r.user_id) } },
      });
      const byUser = new Map(prefs.map((p) => [p.user_id, p]));
      const batch: Prisma.NotificationCreateManyInput[] = [];
      for (const row of rows) {
        const pref = byUser.get(row.user_id);
        if (pref && !pref.flashcard_reminders) continue;
        const warning = evening && row.at_risk && pref?.streak_warning !== false
          && vn.time >= (pref?.streak_time ?? DEFAULT_NOTIFICATION_SETTINGS.streakTime);
        const zone = pref?.time_zone ?? DEFAULT_NOTIFICATION_SETTINGS.timeZone;
        let local;
        try {
          local = warning ? vn : reminderLocalTime(now, zone);
        } catch {
          continue;
        }
        if (!warning && local.time < (pref?.reminder_time ?? DEFAULT_NOTIFICATION_SETTINGS.reminderTime)) continue;
        batch.push({
          user_id: row.user_id,
          type: warning ? 'flashcards_streak' : 'flashcards_due',
          day_key: local.day,
          title: warning ? 'Giữ chuỗi học Flashcard của bạn' : 'Đến giờ học Flashcard',
          body: warning
            ? 'Học thêm ' + row.remaining + ' thẻ khác nhau trước 0 giờ Việt Nam để giữ chuỗi.'
            : 'Bạn còn ' + row.remaining + ' thẻ để đạt mục tiêu hôm nay.',
          data: { due_count_at_creation: row.due, time_zone: warning ? 'Asia/Ho_Chi_Minh' : zone, remaining: row.remaining },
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

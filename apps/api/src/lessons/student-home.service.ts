import { learnerLevel, titleCollection, titleAt } from '../flashcards/level.service.js';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { EnrollmentsService } from '../enrollments/enrollments.service.js';
import { DashboardService } from './dashboard.service.js';
import type { MinuteDto } from './dto/student-home.dto.js';

const dayMs = 86400000;
export function localDay(now: Date) {
  return new Date(now.getTime() + 7 * 3600000).toISOString().slice(0, 10);
}
export function activitySummary(today: string, days: string[]) {
  const active = new Set(days);
  const date = new Date(today);
  const monday = date.getTime() - ((date.getUTCDay() + 6) % 7) * dayMs;
  let cursor = date.getTime() - (active.has(today) ? 0 : dayMs),
    streak = 0;
  while (active.has(new Date(cursor).toISOString().slice(0, 10))) {
    streak++;
    cursor -= dayMs;
  }
  return {
    today,
    streak,
    days: days.filter((d) => Date.parse(d) >= monday && d <= today),
  };
}
export function studySeries(
  today: string,
  rows: { day: Date; minutes: number }[],
) {
  const minutes = new Map(
    rows.map((row) => [row.day.toISOString().slice(0, 10), row.minutes]),
  );
  return Array.from({ length: 30 }, (_, i) => {
    const day = new Date(Date.parse(today) - (29 - i) * dayMs)
      .toISOString()
      .slice(0, 10);
    return { day, minutes: minutes.get(day) ?? 0 };
  });
}
@Injectable()
export class StudentHomeService {
  constructor(
    private readonly db: PrismaService,
    private readonly dashboard: DashboardService,
    private readonly access: EnrollmentsService,
  ) {}
  goal(id: string, minutes: number) {
    return this.db.user.update({
      where: { id },
      data: { goal_minutes: minutes },
      select: { goal_minutes: true },
    });
  }
  async minute(user_id: string, dto: MinuteDto) {
    const allowed =
      'cardId' in dto
        ? await this.db.flashCard.findFirst({
            where: { user_id, id: dto.cardId },
            select: { id: true },
          })
        : await this.db.enrollment.findFirst({
            where: {
              course: { is: { lessions: { some: { id: dto.lessonId } } } },
              AND: [this.access.accessibleBy(user_id)],
            },
            select: { id: true },
          });
    if (!allowed) throw new NotFoundException();
    // A single counter across tabs and devices, using the server clock.
    await this.db
      .$executeRaw`INSERT INTO study_days(user_id,day,minutes,last_tick)
 VALUES (${user_id}::uuid,(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,1,now())
 ON CONFLICT(user_id,day) DO UPDATE SET minutes=study_days.minutes+1,last_tick=now()
 WHERE study_days.last_tick<=now()-interval '59 seconds'`;
  }
  chooseTitle(userId: string, tier: number | null) {
    return this.db.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM users WHERE id=${userId}::uuid FOR NO KEY UPDATE`;
      const { level } = await learnerLevel(tx, userId);
      const title = titleAt(level, tier);
      if (tier !== null && title.tier !== tier) {
        throw new BadRequestException('Bạn chưa mở khóa danh hiệu này.');
      }
      await tx.user.update({
        where: { id: userId },
        data: { selected_title_tier: tier },
        select: { id: true },
      });
      return { title, selectedTier: tier };
    });
  }

  async profile(user_id: string) {
    const now = new Date();
    const today = localDay(now);
    const start = new Date(Date.parse(today) - 29 * dayMs);
    const [home, user, attempts, reviewed_cards, certificates, progress] =
      await Promise.all([
        this.read(user_id, now),
        this.db.user.findUniqueOrThrow({
          where: { id: user_id },
          select: {
            created_at: true,
            studyDays: {
              where: { day: { gte: start, lte: new Date(today) } },
              select: { day: true, minutes: true },
            },
          },
        }),
        this.db.attempt.count({
          where: { user_id, submitted_at: { not: null } },
        }),
        this.db.flashCard.count({
          where: { user_id, last_reviewed_at: { not: null } },
        }),
        this.db.credential.count({
          where: {
            enrollment: { user_id },
            revoked_at: null,
            status: { in: ['pending_anchor', 'anchored'] },
          },
        }),
        learnerLevel(this.db, user_id, today),
      ]);
    const activity = studySeries(today, user.studyDays);
    return {
      ...home,
      level: progress.level,
      title: progress.title,
      selectedTier: progress.selectedTier,
      titles: titleCollection(progress.level),
      joined: localDay(user.created_at),
      attempts,
      reviewed_cards,
      certificates,
      activity,
      minutes: activity[29].minutes,
    };
  }
  async read(user_id: string, now = new Date()) {
    const today = localDay(now);
    const [base, user, due, dates, attempts] = await Promise.all([
      this.dashboard.getDashboard(user_id),
      this.db.user.findUniqueOrThrow({
        where: { id: user_id },
        select: {
          goal_minutes: true,
          studyDays: {
            where: { day: new Date(today) },
            select: { minutes: true },
          },
        },
      }),
      this.db.flashCard.count({ where: { user_id, due_at: { lte: now } } }),
      // Prisma binds JS dates as UTC wall time in the connection's zone. Match its readback before computing the Vietnamese day.
      this.db.$queryRaw<
        { day: string }[]
      >`SELECT to_char(d,'YYYY-MM-DD') AS day FROM (
 SELECT day AS d FROM study_days WHERE user_id=${user_id}::uuid
 UNION SELECT (r.reviewed_at::timestamp + interval '7 hours')::date FROM flashcard_reviews r JOIN flashcards f ON f.id=r.flashcard_id WHERE f.user_id=${user_id}::uuid
 UNION SELECT (submitted_at+interval '7 hours')::date FROM attempts WHERE user_id=${user_id}::uuid AND submitted_at IS NOT NULL
 UNION SELECT (p.completed_at::timestamp + interval '7 hours')::date FROM lesson_progress p JOIN enrollments e ON e.id=p.enrollment_id WHERE e.user_id=${user_id}::uuid AND p.status='completed' AND p.completed_at IS NOT NULL
 ) activity`,
      this.db.attempt.findMany({
        where: { user_id, submitted_at: { not: null } },
        orderBy: [{ submitted_at: 'desc' }, { id: 'desc' }],
        take: 3,
        select: {
          id: true,
          started_at: true,
          submitted_at: true,
          overall_score: true,
          testVersion: { select: { title_snapshot: true } },
        },
      }),
    ]);
    const rows = await this.db.enrollment.findMany({
      where: {
        ...this.access.accessibleBy(user_id),
        course_id: { in: base.recent_courses.map((c) => c.course_id) },
      },
      select: {
        course_id: true,
        _count: {
          select: { lessonProgresses: { where: { status: 'completed' } } },
        },
        course: {
          select: {
            cover: true,
            exam_type: { select: { code: true } },
            _count: { select: { lessions: true } },
            lessions: {
              where: {
                id: {
                  in: base.recent_courses.flatMap((c) =>
                    c.resume_lesson ? [c.resume_lesson.id] : [],
                  ),
                },
              },
              select: { media: { select: { duration_ms: true } } },
            },
          },
        },
      },
    });
    return {
      ...base,
      recent_courses: base.recent_courses.flatMap((c) => {
        const row = rows.find((r) => r.course_id === c.course_id);
        return row
          ? [
              {
                ...c,
                exam: row.course.exam_type.code,
                cover: row.course.cover,
                total: row.course._count.lessions,
                completed: row._count.lessonProgresses,
                duration: row.course.lessions[0]?.media?.duration_ms ?? null,
              },
            ]
          : [];
      }),
      due,
      goal: user.goal_minutes,
      minutes: user.studyDays[0]?.minutes ?? 0,
      ...activitySummary(
        today,
        dates.map((d) => d.day),
      ),
      history: attempts.map((a) => ({
        id: a.id,
        title: a.testVersion.title_snapshot,
        date: a.submitted_at!,
        seconds: Math.max(
          0,
          Math.round(
            (a.submitted_at!.getTime() - a.started_at.getTime()) / 1000,
          ),
        ),
        score: a.overall_score?.toString() ?? null,
      })),
    };
  }
}

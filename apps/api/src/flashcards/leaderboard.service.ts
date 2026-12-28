import { scoredDays } from './quest.service.js';
import { learnerLevel } from './level.service.js';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { BoardQuery } from './dto/leaderboard.dto.js';
type Row = {
  name: string;
  mine: boolean;
  rank: number;
  xp: number;
  reviews: number;
  correct: number;
  goals: number;
  bonus: number;
  above: number | null;
};
@Injectable()
export class LeaderboardService {
  constructor(private readonly db: PrismaService) {}
  async history(userId: string, now = new Date()) {
    const today = new Date(now.getTime() + 7 * 3600000).toISOString().slice(0, 10);
    const days = await this.db.$queryRaw<{
      day: string; review: number; practice: number; goal: number; bonus: number; xp: number; total: number;
    }[]>`
      ${scoredDays(today, userId)}
      SELECT to_char(day, 'YYYY-MM-DD') AS day, review_xp::int AS review,
        practice_xp::int AS practice, goal_xp::int AS goal, bonus::int, xp::int,
        sum(xp) OVER (ORDER BY points.day)::int AS total
      FROM points WHERE xp>0 ORDER BY points.day`;
    return { today, days };
  }

  async list(userId: string, period: BoardQuery['period'], now = new Date()) {
    const today = new Date(now.getTime() + 7 * 3600000)
      .toISOString()
      .slice(0, 10);
    const start = new Date(today);
    if (period === 'week')
      start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
    if (period === 'month') start.setUTCDate(1);
    const since = period === 'all' ? null : start.toISOString().slice(0, 10);
    const rows = await this.db.$queryRaw<Row[]>`
 ${scoredDays(today, undefined, since)}, totals AS (
 SELECT user_id,sum(reviews)::int AS reviews,sum(correct)::int AS correct,
 sum(goal)::int AS goals,sum(bonus)::int AS bonus,sum(xp)::int AS xp
 FROM points WHERE (${since}::date IS NULL OR day>=${since}::date) GROUP BY user_id
 ), scores AS (
 SELECT t.*,u.display_name AS name,t.user_id=${userId}::uuid AS mine FROM totals t
 JOIN users u ON u.id=t.user_id AND u.status='active'
 JOIN user_roles r ON r.user_id=t.user_id AND r.role='student'
 ), ranked AS (
 SELECT *,row_number() OVER w AS place,lag(xp) OVER w AS above
 FROM scores WHERE xp>0 WINDOW w AS (ORDER BY xp DESC,user_id)
 )
 SELECT name,mine,place::int AS rank,xp,reviews,correct,goals,bonus,above FROM ranked
 WHERE place<=10 OR mine ORDER BY place`;
    const mine = rows.find((r) => r.mine);
    return {
      progress: await learnerLevel(this.db, userId, today),
      period,
      since,
      today,
      top: rows
        .slice(0, 10)
        .map(({ name, mine, rank, xp }) => ({ name, mine, rank, xp })),
      mine: mine ?? null,
    };
  }
}

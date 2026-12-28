import { scoredDays } from './quest.service.js';
import { learnerLevel, levelAt, titleAt } from './level.service.js';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { BoardQuery } from './dto/leaderboard.dto.js';
type Row = {
  profile: string | null;
  show_title: boolean;
  selected: number | null;
  lifetime: number;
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
 ${scoredDays(today)}, scoped AS (
 SELECT *, (${since}::date IS NULL OR day>=${since}::date) AS in_period FROM points
 ), totals AS (
 SELECT user_id, sum(xp)::int AS lifetime,
 (sum(reviews) FILTER (WHERE in_period))::int AS reviews,
 (sum(correct) FILTER (WHERE in_period))::int AS correct,
 (sum(goal) FILTER (WHERE in_period))::int AS goals,
 (sum(bonus) FILTER (WHERE in_period))::int AS bonus,
 (sum(xp) FILTER (WHERE in_period))::int AS xp
 FROM scoped GROUP BY user_id
 ), scores AS (
 SELECT t.*,CASE WHEN u.profile_public THEN u.id END AS profile,
 (u.profile_public AND u.share_title) AS show_title,u.selected_title_tier AS selected,u.display_name AS name,t.user_id=${userId}::uuid AS mine FROM totals t
 JOIN users u ON u.id=t.user_id AND u.status='active'
 JOIN user_roles r ON r.user_id=t.user_id AND r.role='student'
 ), ranked AS (
 SELECT *,row_number() OVER w AS place,lag(xp) OVER w AS above
 FROM scores WHERE xp>0 WINDOW w AS (ORDER BY xp DESC,user_id)
 )
 SELECT profile,show_title,selected,lifetime,name,mine,place::int AS rank,xp,reviews,correct,goals,bonus,above FROM ranked
 WHERE place<=10 OR mine ORDER BY place`;
    const mine = rows.find((r) => r.mine);
    const progress = await learnerLevel(this.db, userId, today);
    return {
      progress,
      period,
      since,
      today,
      top: rows
        .slice(0, 10)
        .map(({ name, mine, rank, xp, lifetime, selected, profile, show_title }) => {
          const { level } = levelAt(lifetime);
          return { name, mine, rank, xp, profile, ...(show_title ? { level, title: titleAt(level, selected) } : {}) };
        }),
      mine: mine ? { ...mine, level: progress.level, title: progress.title } : null,
    };
  }
}

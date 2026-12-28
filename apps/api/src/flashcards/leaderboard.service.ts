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
  above: number | null;
};
@Injectable()
export class LeaderboardService {
  constructor(private readonly db: PrismaService) {}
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
 WITH daily AS (
 SELECT user_id,day,count(*) AS studied,count(*) FILTER(WHERE reviewed) AS reviews,
 count(*) FILTER(WHERE correct) AS correct
 FROM flashcard_activity
 WHERE day<=${today}::date AND (${since}::date IS NULL OR day>=${since}::date)
 GROUP BY user_id,day
 ), totals AS (
 SELECT d.user_id,sum(d.reviews)::int AS reviews,sum(d.correct)::int AS correct,
 count(*) FILTER(WHERE d.studied>=coalesce((SELECT target FROM flashcard_goals g
 WHERE g.user_id=d.user_id AND g.day<=d.day ORDER BY g.day DESC LIMIT 1),20))::int AS goals
 FROM daily d GROUP BY d.user_id
 ), scores AS (
 SELECT t.*,u.display_name AS name,t.user_id=${userId}::uuid AS mine,
 2*reviews+3*correct+10*goals AS xp FROM totals t
 JOIN users u ON u.id=t.user_id AND u.status='active'
 JOIN user_roles r ON r.user_id=t.user_id AND r.role='student'
 ), ranked AS (
 SELECT *,row_number() OVER w AS place,lag(xp) OVER w AS above
 FROM scores WHERE xp>0 WINDOW w AS (ORDER BY xp DESC,user_id)
 )
 SELECT name,mine,place::int AS rank,xp,reviews,correct,goals,above FROM ranked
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

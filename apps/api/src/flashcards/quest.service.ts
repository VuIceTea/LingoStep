import { Prisma } from '../generated/prisma/client.js';

const daily = 5;
const weekly = 3;
const dayXP = 5;
const weekXP = 25;

export function quests(reviews: number, correct: number, reviewDays: number, correctDays: number) {
  return [
    { kind: 'review', period: 'day', count: reviews, target: daily, reward: dayXP },
    { kind: 'practice', period: 'day', count: correct, target: daily, reward: dayXP },
    { kind: 'review', period: 'week', count: reviewDays, target: weekly, reward: weekXP },
    { kind: 'practice', period: 'week', count: correctDays, target: weekly, reward: weekXP },
  ].map(q => ({ ...q, count: Math.min(q.count, q.target), done: q.count >= q.target }));
}

// Credit weekly bonuses on the qualifying day, even for weeks spanning two months.
export function scoredDays(today: string, userId?: string, since?: string | null, scope?: Prisma.Sql) {
  return Prisma.sql`
    WITH daily AS (
      SELECT user_id, day, count(*) AS studied,
        count(*) FILTER (WHERE reviewed) AS reviews,
        count(*) FILTER (WHERE correct) AS correct
      FROM flashcard_activity WHERE day<=${today}::date
        ${userId ? Prisma.sql`AND user_id=${userId}::uuid` : Prisma.empty}
        ${since ? Prisma.sql`AND day>=date_trunc('week',${since}::date::timestamp)::date` : Prisma.empty}
      ${scope ?? Prisma.empty}
      GROUP BY user_id, day
    ), running AS (
      SELECT d.*, count(*) FILTER (WHERE reviews>=${daily}) OVER w AS rd,
        count(*) FILTER (WHERE correct>=${daily}) OVER w AS cd,
        (studied>=coalesce((SELECT target FROM flashcard_goals g
          WHERE g.user_id=d.user_id AND g.day<=d.day ORDER BY g.day DESC LIMIT 1),20))::int AS goal
      FROM daily d WINDOW w AS (PARTITION BY user_id,date_trunc('week',day::timestamp) ORDER BY day)
    ), scored AS (
      SELECT *,
        (reviews>=${daily})::int * (${dayXP} + (rd=${weekly})::int * ${weekXP}) +
        (correct>=${daily})::int * (${dayXP} + (cd=${weekly})::int * ${weekXP}) AS bonus
      FROM running
    ), contributions AS (
      SELECT *, 2*reviews AS review_xp, 3*correct AS practice_xp, 10*goal AS goal_xp
      FROM scored
    ), points AS (
      SELECT *, review_xp+practice_xp+goal_xp+bonus AS xp FROM contributions
    )`;
}

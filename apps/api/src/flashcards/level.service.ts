import type { Prisma } from '../generated/prisma/client.js';

// Each level costs 100 XP more than the previous one.
export function levelAt(xp: number) {
  const level = Math.floor((1 + Math.sqrt(1 + 8 * xp / 100)) / 2);
  const required = level * 100;
  const earned = xp - 50 * level * (level - 1);
  return { level, xp, earned, required, remaining: required - earned };
}

export async function learnerLevel(
  tx: Prisma.TransactionClient,
  userId: string,
  today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10),
) {
  const [row] = await tx.$queryRaw<{ xp: number }[]>`
    WITH daily AS (
      SELECT day, count(*) AS studied,
        count(*) FILTER (WHERE reviewed) AS reviews,
        count(*) FILTER (WHERE correct) AS correct
      FROM flashcard_activity WHERE user_id=${userId}::uuid AND day<=${today}::date
      GROUP BY day
    )
    SELECT coalesce(sum(2*reviews + 3*correct +
      CASE WHEN studied >= coalesce((SELECT target FROM flashcard_goals g
        WHERE g.user_id=${userId}::uuid AND g.day<=d.day
        ORDER BY g.day DESC LIMIT 1),20) THEN 10 ELSE 0 END),0)::int AS xp
    FROM daily d`;
  return levelAt(row.xp);
}

export async function startLevelCheck(tx: Prisma.TransactionClient, userId: string) {
  // Serialize XP changes so concurrent requests cannot celebrate the same crossing.
  await tx.$queryRaw`SELECT id FROM users WHERE id=${userId}::uuid FOR NO KEY UPDATE`;
  const before = await learnerLevel(tx, userId);
  return async () => {
    const progress = await learnerLevel(tx, userId);
    return { progress, levelUp: progress.level > before.level };
  };
}

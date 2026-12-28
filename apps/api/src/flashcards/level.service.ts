import { quests, scoredDays } from './quest.service.js';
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
  const [row] = await tx.$queryRaw<{
    xp: number; bonus: number; reviews: number; correct: number; rd: number; cd: number;
  }[]>`
    ${scoredDays(today, userId)}
    SELECT coalesce(sum(xp),0)::int AS xp, coalesce(sum(bonus),0)::int AS bonus,
      coalesce(max(reviews) FILTER (WHERE day=${today}::date),0)::int AS reviews,
      coalesce(max(correct) FILTER (WHERE day=${today}::date),0)::int AS correct,
      coalesce(max(rd) FILTER (WHERE day>=date_trunc('week',${today}::date::timestamp)),0)::int AS rd,
      coalesce(max(cd) FILTER (WHERE day>=date_trunc('week',${today}::date::timestamp)),0)::int AS cd
    FROM points`;
  return { ...levelAt(row.xp), bonus: row.bonus, quests: quests(row.reviews, row.correct, row.rd, row.cd) };
}

export async function startLevelCheck(tx: Prisma.TransactionClient, userId: string) {
  // Serialize XP changes so concurrent requests cannot celebrate the same crossing.
  await tx.$queryRaw`SELECT id FROM users WHERE id=${userId}::uuid FOR NO KEY UPDATE`;
  const before = await learnerLevel(tx, userId);
  return async () => {
    const progress = await learnerLevel(tx, userId);
    return { progress, questXP: progress.bonus - before.bonus, levelUp: progress.level > before.level };
  };
}

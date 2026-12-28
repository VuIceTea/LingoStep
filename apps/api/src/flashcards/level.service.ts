import { quests, scoredDays } from './quest.service.js';
import type { Prisma } from '../generated/prisma/client.js';

const titles = [
  { level: 1, name: 'Tân binh' },
  { level: 3, name: 'Khám phá' },
  { level: 5, name: 'Chinh phục' },
  { level: 10, name: 'Tinh anh' },
  { level: 15, name: 'Cao thủ' },
  { level: 20, name: 'Huyền thoại' },
];

export function titleAt(level: number, selected?: number | null) {
  const next = titles.findIndex(t => t.level > level);
  const highest = next < 0 ? titles.length : next;
  const tier = selected && selected > 0 && selected <= highest ? selected : highest;
  return { tier, name: titles[tier - 1].name, next: titles[next] ?? null };
}

export function titleCollection(level: number) {
  return titles.map((title, index) => ({
    ...title, tier: index + 1, unlocked: level >= title.level,
  }));
}

export async function unlockTitles(
  tx: Prisma.TransactionClient, userId: string, before: number, after: number,
) {
  const crossed = titleCollection(after).filter(t => t.unlocked && t.level > before);
  if (!crossed.length) return [];
  const saved = await tx.notification.createManyAndReturn({
    data: crossed.map(({ tier, level, name }) => ({
      user_id: userId,
      type: 'learner_title',
      day_key: String(level),
      title: 'Mở khóa danh hiệu ' + name,
      body: 'Bạn đã đạt cấp ' + level + ' và nhận danh hiệu ' + name + '!',
      data: { tier, name, level },
    })),
    select: { day_key: true },
    skipDuplicates: true,
  });
  return crossed.filter(t => saved.some(row => row.day_key === String(t.level)));
}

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
    selected: number | null; xp: number; bonus: number; reviews: number; correct: number; rd: number; cd: number;
  }[]>`
    ${scoredDays(today, userId)}
    SELECT (SELECT selected_title_tier FROM users WHERE id=${userId}::uuid) AS selected,
      coalesce(sum(xp),0)::int AS xp, coalesce(sum(bonus),0)::int AS bonus,
      coalesce(max(reviews) FILTER (WHERE day=${today}::date),0)::int AS reviews,
      coalesce(max(correct) FILTER (WHERE day=${today}::date),0)::int AS correct,
      coalesce(max(rd) FILTER (WHERE day>=date_trunc('week',${today}::date::timestamp)),0)::int AS rd,
      coalesce(max(cd) FILTER (WHERE day>=date_trunc('week',${today}::date::timestamp)),0)::int AS cd
    FROM points`;
  const progress = levelAt(row.xp);
  return { ...progress, selectedTier: row.selected ?? null, title: titleAt(progress.level, row.selected), bonus: row.bonus, quests: quests(row.reviews, row.correct, row.rd, row.cd) };
}

export async function startLevelCheck(tx: Prisma.TransactionClient, userId: string) {
  // Serialize XP changes so concurrent requests cannot celebrate the same crossing.
  await tx.$queryRaw`SELECT id FROM users WHERE id=${userId}::uuid FOR NO KEY UPDATE`;
  const before = await learnerLevel(tx, userId);
  return async () => {
    const progress = await learnerLevel(tx, userId);
    const newTitles = await unlockTitles(tx, userId, before.level, progress.level);
    return { progress, newTitles, questXP: progress.bonus - before.bonus, levelUp: progress.level > before.level };
  };
}

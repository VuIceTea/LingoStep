import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { goalProgress } from './goal-progress.js';

const thresholds = {
  leaf: 1,
  fire: 7,
  book: 100,
  cup: 1000,
  star: 100,
  target: 10,
  bolt: 30,
  gem: 500,
};
type Code = keyof typeof thresholds;
function localDate(date: Date) {
  return new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 10);
}

const titles: Record<Code, string> = {
  leaf: 'Khởi đầu',
  fire: 'Bền bỉ 7 ngày',
  book: 'Vốn từ vững vàng',
  cup: 'Chuyên gia ôn tập',
  star: 'Chăm chỉ',
  target: 'Nhắm trúng đích',
  bolt: 'Kỷ luật 30 ngày',
  gem: 'Chinh phục 500 từ',
};

@Injectable()
export class AchievementService {
  constructor(private readonly db: PrismaService) {}
  list(userId: string) {
    return this.db.$transaction((tx) => evaluate(tx, userId, 'list'));
  }
}
type Source = 'goal' | 'practice' | 'review' | 'list';
export async function unlockBadges(
  tx: Prisma.TransactionClient,
  userId: string,
  source: Exclude<Source, 'list'>,
) {
  return (await evaluate(tx, userId, source)).unlocked;
}
async function evaluate(
  tx: Prisma.TransactionClient,
  userId: string,
  source: Source,
) {
  // Serialize this learner's checks across simultaneous submissions.
  await tx.$queryRaw`SELECT id FROM users WHERE id=${userId}::uuid FOR NO KEY UPDATE`;
  const existing = await tx.flashcardBadge.findMany({
    where: { user_id: userId },
  });
  const known = new Set(existing.map((b) => b.code));
  const checkReviews =
    source === 'list' || (source === 'review' && !known.has('cup'));
  const checkPractice =
    source === 'list' ||
    (source === 'practice' && (!known.has('target') || !known.has('gem')));
  const [progress, reviews, answers] = await Promise.all([
    goalProgress(tx, userId),
    checkReviews
      ? tx.flashCardReview.findMany({
          where: { flashcard: { user_id: userId } },
          orderBy: { reviewed_at: 'asc' },
          take: 1000,
          select: { reviewed_at: true },
        })
      : [],
    checkPractice
      ? tx.$queryRaw<
          {
            word: string;
            session_id: string;
            correct: boolean;
            answered_at: Date;
          }[]
        >`
 SELECT lower(trim(a.front)) AS word,a.session_id,a.correct,a.answered_at
 FROM practice_answers a JOIN practice_sessions s ON s.id=a.session_id
 WHERE s.user_id=${userId}::uuid ORDER BY a.answered_at,a.session_id,a.position`
      : [],
  ]);
  const dates = new Map<Code, string>();
  function reach(code: Code, value: number, day: string) {
    if (value >= thresholds[code] && !dates.has(code)) dates.set(code, day);
  }
  for (const code of ['leaf', 'star', 'cup'] as const) {
    const event = reviews[thresholds[code] - 1];
    if (event) dates.set(code, localDate(event.reviewed_at));
  }
  for (const row of progress.daily) {
    reach('fire', row.run, row.day.toISOString().slice(0, 10));
    reach('bolt', row.run, row.day.toISOString().slice(0, 10));
  }
  const words = new Map<string, { total: number; right: number }>();
  const runs = new Map<string, number>();
  let mastered = 0,
    best = 0;
  const qualifies = (item: { total: number; right: number }) =>
    item.total >= 3 && item.right * 10 >= item.total * 7;
  for (const answer of answers) {
    const word = words.get(answer.word) ?? { total: 0, right: 0 };
    if (qualifies(word)) mastered--;
    word.total++;
    word.right += Number(answer.correct);
    words.set(answer.word, word);
    if (qualifies(word)) mastered++;
    const run = answer.correct ? (runs.get(answer.session_id) ?? 0) + 1 : 0;
    runs.set(answer.session_id, run);
    best = Math.max(run, best);
    const day = localDate(answer.answered_at);
    reach('target', run, day);
    reach('book', mastered, day);
    reach('gem', mastered, day);
  }

  const candidates = Array.from(dates, ([code, day]) => ({
    user_id: userId,
    code,
    earned_on: new Date(day),
  })).filter((row) => !known.has(row.code));
  const granted = candidates.length
    ? await tx.flashcardBadge.createManyAndReturn({
        data: candidates,
        skipDuplicates: true,
      })
    : [];
  const unlocked = granted.map((b) => b.code as Code);
  if (unlocked.length) {
    await tx.notification.createMany({
      data: unlocked.map((code) => ({
        user_id: userId,
        type: 'flashcard_badge',
        day_key: code,
        title: 'Mở khóa huy hiệu: ' + titles[code],
        body: 'Chúc mừng bạn đã đạt huy hiệu ' + titles[code] + '!',
        data: { code },
      })),
      skipDuplicates: true,
    });
  }
  const saved = [...existing, ...granted];
  const earned = new Map(
    saved.map((row) => [row.code, row.earned_on.toISOString().slice(0, 10)]),
  );
  const counts = {
    leaf: reviews.length,
    fire: progress.best,
    book: mastered,
    cup: reviews.length,
    star: reviews.length,
    target: best,
    bolt: progress.best,
    gem: mastered,
  };
  return {
    unlocked,
    streak: progress.streak,
    badges: (Object.keys(thresholds) as Code[]).map((code) => ({
      code,
      goal: thresholds[code],
      value: earned.has(code)
        ? thresholds[code]
        : Math.min(counts[code], thresholds[code]),
      earnedOn: earned.get(code) ?? null,
    })),
  };
}

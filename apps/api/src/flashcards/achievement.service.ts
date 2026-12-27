import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { GoalService } from './goal.service.js';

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
@Injectable()
export class AchievementService {
  constructor(
    private readonly db: PrismaService,
    private readonly goals: GoalService,
  ) {}
  async list(userId: string) {
    const [progress, reviews, answers] = await Promise.all([
      this.goals.progress(userId),
      this.db.flashCardReview.findMany({
        where: { flashcard: { user_id: userId } },
        orderBy: { reviewed_at: 'asc' },
        take: 1000,
        select: { reviewed_at: true },
      }),
      this.db.$queryRaw<
        {
          word: string;
          session_id: string;
          correct: boolean;
          answered_at: Date;
        }[]
      >`
 SELECT lower(trim(a.front)) AS word,a.session_id,a.correct,a.answered_at
 FROM practice_answers a JOIN practice_sessions s ON s.id=a.session_id
 WHERE s.user_id=${userId}::uuid ORDER BY a.answered_at,a.session_id,a.position`,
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
    if (dates.size)
      await this.db.flashcardBadge.createMany({
        data: Array.from(dates, ([code, day]) => ({
          user_id: userId,
          code,
          earned_on: new Date(day),
        })),
        skipDuplicates: true,
      });
    const saved = await this.db.flashcardBadge.findMany({
      where: { user_id: userId },
    });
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
}

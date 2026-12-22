import type { Prisma } from '../generated/prisma/client.js';

type DailyRow = { day: string; reviews: bigint; cards: bigint };
export async function flashcardStats(tx: Prisma.TransactionClient, userId: string, days: number, now = new Date()) {
  // Calendar days in UTC, including today.
  const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - days + 1));
  const [total, due, newCards, scheduled, ratings, daily] = await Promise.all([
    tx.flashCard.count({ where: { user_id: userId } }),
    tx.flashCard.count({ where: { user_id: userId, due_at: { lte: now } } }),
    tx.flashCard.count({ where: { user_id: userId, last_reviewed_at: null } }),
    tx.flashCard.count({ where: { user_id: userId, due_at: { gt: now } } }),
    tx.flashCardReview.groupBy({
      by: ['rating'], where: { flashcard: { user_id: userId }, reviewed_at: { gte: since, lte: now } },
      _count: { _all: true },
    }),
    tx.$queryRaw<DailyRow[]>`SELECT to_char(r.reviewed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
      count(*) AS reviews, count(DISTINCT r.flashcard_id) AS cards
      FROM flashcard_reviews r JOIN flashcards c ON c.id = r.flashcard_id
      WHERE c.user_id = ${userId}::uuid AND r.reviewed_at >= ${since} AND r.reviewed_at <= ${now}
      GROUP BY 1 ORDER BY 1`,
  ]);
  const byRating = { again: 0, hard: 0, good: 0, easy: 0 };
  for (const row of ratings) {
    if (row.rating === 'again' || row.rating === 'hard' || row.rating === 'good' || row.rating === 'easy')
      byRating[row.rating] = row._count._all;
  }
  const reviews = Object.values(byRating).reduce((a, b) => a + b, 0);
  return {
    since, until: now, cards: { total, due, new: newCards, scheduled },
    reviews: { total: reviews, by_rating: byRating,
      good_or_easy_percentage: reviews ? Math.round((byRating.good + byRating.easy) / reviews * 10000) / 100 : null },
    daily: daily.map(row => ({ date: row.day, reviews: Number(row.reviews), cards: Number(row.cards) })),
  };
}

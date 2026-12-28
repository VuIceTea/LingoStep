import type { Prisma } from '../generated/prisma/client.js';
const DAY = 86400000;
function todayInVietnam(now: Date) {
  return new Date(Math.floor((now.getTime() + 7 * 3600000) / DAY) * DAY);
}
export async function recordActivity(
  tx: Prisma.TransactionClient,
  userId: string,
  cardId: string,
  activity: 'review' | 'correct' | 'attempt',
  now = new Date(),
) {
  const key = { user_id: userId, card_id: cardId, day: todayInVietnam(now) };
  const flags =
    activity === 'review'
      ? { reviewed: true }
      : activity === 'correct'
        ? { correct: true }
        : {};
  const result = await tx.flashcardActivity.createMany({
    data: [{ ...key, ...flags }],
    skipDuplicates: true,
  });
  if (!result.count && activity !== 'attempt') {
    await tx.flashcardActivity.update({
      where: { user_id_day_card_id: key },
      data: flags,
    });
  }
}
export async function goalProgress(
  tx: Prisma.TransactionClient,
  userId: string,
  target?: number,
) {
  const today = todayInVietnam(new Date());
  if (target !== undefined) {
    await tx.flashcardGoal.upsert({
      where: { user_id_day: { user_id: userId, day: today } },
      create: { user_id: userId, day: today, target },
      update: { target },
    });
  }
  const where = { user_id: userId, day: { lte: today } };
  const [goals, activity] = await Promise.all([
    tx.flashcardGoal.findMany({
      where,
      select: { day: true, target: true },
      orderBy: { day: 'asc' },
    }),
    tx.flashcardActivity.groupBy({
      by: ['day'],
      where,
      _count: { card_id: true },
      orderBy: { day: 'asc' },
    }),
  ]);
  let index = 0,
    required = 20,
    run = 0,
    best = 0,
    last = 0;
  const daily = activity.map((row) => {
    const time = row.day.getTime();
    while (index < goals.length && goals[index].day.getTime() <= time)
      required = goals[index++].target;
    const count = row._count.card_id;
    if (count >= required) {
      run = last === time - DAY ? run + 1 : 1;
      last = time;
      best = Math.max(best, run);
    }
    return { day: row.day, count, run: count >= required ? run : 0 };
  });
  return {
    today,
    goals,
    daily,
    best,
    streak: last >= today.getTime() - DAY ? run : 0,
    target: goals.at(-1)?.target ?? 20,
  };
}

import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
const DAY = 86400000;
function todayInVietnam(now: Date) {
  return new Date(Math.floor((now.getTime() + 7 * 3600000) / DAY) * DAY);
}
export async function recordActivity(
  tx: Prisma.TransactionClient,
  userId: string,
  cardId: string,
  now = new Date(),
) {
  await tx.flashcardActivity.createMany({
    data: [{ user_id: userId, card_id: cardId, day: todayInVietnam(now) }],
    skipDuplicates: true,
  });
}
@Injectable()
export class GoalService {
  constructor(private readonly db: PrismaService) {}
  async progress(userId: string, target?: number) {
    const today = todayInVietnam(new Date());
    if (target !== undefined) {
      await this.db.flashcardGoal.upsert({
        where: { user_id_day: { user_id: userId, day: today } },
        create: { user_id: userId, day: today, target },
        update: { target },
      });
    }
    const where = { user_id: userId, day: { lte: today } };
    const [goals, activity] = await this.db.$transaction(
      [
        this.db.flashcardGoal.findMany({
          where,
          select: { day: true, target: true },
          orderBy: { day: 'asc' },
        }),
        this.db.flashcardActivity.groupBy({
          by: ['day'],
          where,
          _count: { card_id: true },
          orderBy: { day: 'asc' },
        }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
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
}

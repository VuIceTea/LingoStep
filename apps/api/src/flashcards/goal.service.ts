import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { goalProgress } from './goal-progress.js';
import { unlockBadges } from './achievement.service.js';
@Injectable()
export class GoalService {
  constructor(private readonly db: PrismaService) {}
  progress(userId: string, target?: number) {
    return this.db.$transaction(
      async (tx) => {
        const progress = await goalProgress(tx, userId, target);
        if (target === undefined) return progress;
        const unlocked = await unlockBadges(tx, userId, 'goal');
        return { ...progress, unlocked };
      },
      {
        isolationLevel:
          target === undefined
            ? Prisma.TransactionIsolationLevel.RepeatableRead
            : Prisma.TransactionIsolationLevel.ReadCommitted,
      },
    );
  }
}

import { startLevelCheck } from './level.service.js';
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
        const finish = target === undefined ? null : await startLevelCheck(tx, userId);
        const progress = await goalProgress(tx, userId, target);
        if (!finish) return progress;
        const unlocked = await unlockBadges(tx, userId, 'goal');
        return { ...progress, unlocked, ...await finish() };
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

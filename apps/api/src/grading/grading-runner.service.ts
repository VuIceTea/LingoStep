import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { GradingService } from './grading.service.js';
import { gradeStored } from './grade-stored.js';
@Injectable()
export class GradingRunner implements OnApplicationBootstrap, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running = false;
  private readonly logger = new Logger(GradingRunner.name);
  async tryGrade(id: string) {
    try {
      await this.grade(id);
    } catch {
      this.logger.warn('Chưa thể chấm lượt thi ' + id + '; sẽ thử lại.');
    }
  }
  async retryPending() {
    if (this.running) return;
    this.running = true;
    try {
      const rows = await this.prisma.attempt.findMany({
        where: { status: 'submitted' },
        select: { id: true },
        orderBy: { submitted_at: 'asc' },
        take: 50,
      });
      for (const row of rows) await this.tryGrade(row.id);
    } catch {
      this.logger.warn('Không thể lấy lượt thi chờ chấm.');
    } finally {
      this.running = false;
    }
  }
  onApplicationBootstrap() {
    if (process.env.NODE_ENV === 'test' || process.env.VITEST) return;
    this.timer = setInterval(() => void this.retryPending(), 30000);
    this.timer.unref();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  constructor(
    private readonly prisma: PrismaService,
    private readonly grading: GradingService,
  ) {}
  async grade(id: string) {
    return this.prisma.$transaction((tx) => gradeStored(tx, this.grading, id));
  }
}

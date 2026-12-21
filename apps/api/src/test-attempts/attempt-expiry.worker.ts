import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
@Injectable()
export class AttemptExpiryWorker
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private timer?: NodeJS.Timeout;
  private running = false;
  private readonly logger = new Logger(AttemptExpiryWorker.name);
  constructor(private readonly prisma: PrismaService) {}
  async sweep() {
    if (this.running) return;
    this.running = true;
    try {
      await this.prisma
        .$executeRaw`UPDATE attempts SET status = 'submitted', submitted_at = deadline_at, completion_reason = 'timeout', revision = revision + 1 WHERE status = 'in_progress' AND deadline_at IS NOT NULL AND deadline_at <= CURRENT_TIMESTAMP`;
    } catch {
      this.logger.warn('Không thể cập nhật lượt thi hết giờ. Sẽ thử lại.');
    } finally {
      this.running = false;
    }
  }
  onApplicationBootstrap() {
    if (process.env.NODE_ENV === 'test' || process.env.VITEST) return;
    this.timer = setInterval(() => void this.sweep(), 30000);
    this.timer.unref();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
}

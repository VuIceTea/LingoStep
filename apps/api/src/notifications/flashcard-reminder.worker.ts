import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { NotificationsService } from './notifications.service.js';

@Injectable()
export class FlashcardReminderWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running = false;
  private readonly logger = new Logger(FlashcardReminderWorker.name);
  constructor(private readonly notifications: NotificationsService) {}
  async sweep() {
    if (this.running) return;
    this.running = true;
    try { await this.notifications.generateFlashcardReminders(); }
    catch { this.logger.warn('Chưa thể tạo nhắc ôn flashcard. Sẽ thử lại.'); }
    finally { this.running = false; }
  }
  onApplicationBootstrap() {
    if (process.env.NODE_ENV === 'test' || process.env.VITEST) return;
    void this.sweep();
    this.timer = setInterval(() => void this.sweep(), 300000);
    this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }
}

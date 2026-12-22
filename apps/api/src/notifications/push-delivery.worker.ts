import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { PushDeliveryService } from './push-delivery.service.js';
import { pushEnabled } from './push-config.js';

@Injectable()
export class PushDeliveryWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running = false;
  private readonly logger = new Logger(PushDeliveryWorker.name);
  constructor(private readonly delivery: PushDeliveryService) {}
  async sweep() {
    if (this.running) return;
    this.running = true;
    try {
      await this.delivery.enqueue();
      for (let i = 0; i < 20; i++) if (!(await this.delivery.processOne())) break;
    } catch { this.logger.warn('Chưa thể xử lý hàng đợi push. Sẽ thử lại.'); }
    finally { this.running = false; }
  }
  onApplicationBootstrap() {
    if (!pushEnabled() || process.env.NODE_ENV === 'test' || process.env.VITEST) return;
    void this.sweep();
    this.timer = setInterval(() => void this.sweep(), 60000);
    this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }
}

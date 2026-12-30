import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { AdminCampaignsService } from './admin-campaigns.service.js';
@Injectable()
export class CampaignWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running = false;
  constructor(private campaigns: AdminCampaignsService) {}
  async tick() {
    if (this.running) return;
    this.running = true;
    try {
      for (let i = 0; i < 10; i++) if (!(await this.campaigns.due())) break;
    } catch {
      Logger.warn(
        'Không xử lý được lịch gửi. Sẽ thử lại sau 15 giây.',
        'CampaignWorker',
      );
    } finally {
      this.running = false;
    }
  }
  onApplicationBootstrap() {
    if (process.env.NODE_ENV === 'test' || process.env.VITEST) return;
    void this.tick();
    this.timer = setInterval(() => void this.tick(), 15000);
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }
}

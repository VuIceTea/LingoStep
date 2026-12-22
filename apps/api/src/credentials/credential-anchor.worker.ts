import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { CredentialAnchorService } from './credential-anchor.service.js';
import { credentialChainEnabled } from './credential-chain.js';

@Injectable()
export class CredentialAnchorWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running = false;
  private readonly logger = new Logger(CredentialAnchorWorker.name);
  constructor(private readonly anchors: CredentialAnchorService) {}

  async sweep() {
    if (this.running) return;
    this.running = true;
    try {
      for (let i = 0; i < 10; i++) if (!(await this.anchors.processOne())) break;
    } catch {
      this.logger.warn('Credential anchor sweep failed; will retry.');
    } finally { this.running = false; }
  }
  onApplicationBootstrap() {
    if (!credentialChainEnabled() || process.env.NODE_ENV === 'test' || process.env.VITEST) return;
    void this.sweep();
    this.timer = setInterval(() => void this.sweep(), 15000);
    this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }
}

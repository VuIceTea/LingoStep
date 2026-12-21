import {GradingModule} from '../grading/grading.module.js';
import {AttemptExpiryWorker} from './attempt-expiry.worker.js';
import {MediaModule} from '../media/media.module.js';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TestAttemptsController } from './test-attempts.controller.js';
import { TestAttemptsService } from './test-attempts.service.js';

@Module({
  imports: [PrismaModule, MediaModule, GradingModule],
  controllers: [TestAttemptsController],
  providers: [TestAttemptsService, AttemptExpiryWorker],
})
export class TestAttemptsModule {}

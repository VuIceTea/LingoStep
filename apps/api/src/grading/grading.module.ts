import { AdminAttemptsController } from './admin-attempts.controller.js';
import { AdminAttemptsService } from './admin-attempts.service.js';
import { RetryReviewController } from './retry-review.controller.js';
import { TeacherReviewService } from './teacher-review.service.js';
import { TeacherReviewController } from './teacher-review.controller.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { GradingRunner } from './grading-runner.service.js';
import { Module } from '@nestjs/common';
import { GradingService } from './grading.service.js';
@Module({
  imports: [PrismaModule],
  controllers: [
    AdminAttemptsController,
    TeacherReviewController,
    RetryReviewController,
  ],
  providers: [
    AdminAttemptsService,
    GradingService,
    GradingRunner,
    TeacherReviewService,
  ],
  exports: [GradingService, GradingRunner],
})
export class GradingModule {}

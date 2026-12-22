import { RetryReviewController } from './retry-review.controller.js';
import { TeacherReviewService } from './teacher-review.service.js';
import { TeacherReviewController } from './teacher-review.controller.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { GradingRunner } from './grading-runner.service.js';
import { Module } from '@nestjs/common';
import { GradingService } from './grading.service.js';
@Module({
  imports: [PrismaModule],
  controllers: [TeacherReviewController, RetryReviewController],
  providers: [GradingService, GradingRunner, TeacherReviewService],
  exports: [GradingService, GradingRunner],
})
export class GradingModule {}

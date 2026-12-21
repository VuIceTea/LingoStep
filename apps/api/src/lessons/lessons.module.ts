import { MediaModule } from '../media/media.module.js';
import { Module } from '@nestjs/common';
import { EnrollmentsModule } from '../enrollments/enrollments.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AdminLessonsController } from './admin-lessons.controller.js';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';
import { LessonProgressController } from './lesson-progress.controller.js';
import { LessonProgressService } from './lesson-progress.service.js';
import { LessonsController } from './lessons.controller.js';
import { LessonsService } from './lessons.service.js';

@Module({
  imports: [PrismaModule, EnrollmentsModule, MediaModule],
  controllers: [
    LessonsController,
    AdminLessonsController,
    LessonProgressController,
    DashboardController,
  ],
  providers: [LessonsService, LessonProgressService, DashboardService],
})
export class LessonsModule {}

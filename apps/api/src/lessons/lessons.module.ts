import { Module } from '@nestjs/common';
import { EnrollmentsModule } from '../enrollments/enrollments.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AdminLessonsController } from './admin-lessons.controller.js';
import { LessonProgressController } from './lesson-progress.controller.js';
import { LessonProgressService } from './lesson-progress.service.js';
import { LessonsController } from './lessons.controller.js';
import { LessonsService } from './lessons.service.js';

@Module({
  imports: [PrismaModule, EnrollmentsModule],
  controllers: [
    LessonsController,
    AdminLessonsController,
    LessonProgressController,
  ],
  providers: [LessonsService, LessonProgressService],
})
export class LessonsModule {}

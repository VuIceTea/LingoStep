import {LessonContentController} from './lesson-content.controller.js'
import {ChatSafetyService} from './chat-safety.service.js'
import {ChatSafetyController,ChatReportsController} from './chat-safety.controller.js'
import {NotificationsModule} from '../notifications/notifications.module.js';
import {MessageActionsService} from './message-actions.service.js'
import {MessageFilesController} from './message-files.controller.js'
import {MessageFilesService} from './message-files.service.js'
import { MessagesController } from './messages.controller.js';
import { MessagesService } from './messages.service.js';
import { FeedController } from './feed.controller.js';
import { FeedService } from './feed.service.js';
import { FollowsController } from './follows.controller.js';
import { FollowsService } from './follows.service.js';
import { StudentHomeController } from './student-home.controller.js';
import { StudentHomeService } from './student-home.service.js';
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
  imports: [NotificationsModule, PrismaModule, EnrollmentsModule, MediaModule],
  controllers: [LessonContentController,
    ChatSafetyController,ChatReportsController,
    MessageFilesController,
    MessagesController,
    FeedController,
    FollowsController,
    StudentHomeController,
    LessonsController,
    AdminLessonsController,
    LessonProgressController,
    DashboardController,
  ],
  exports: [MessageFilesService],
  providers: [
    ChatSafetyService,
    MessageActionsService,
    MessageFilesService,
    MessagesService,
    FeedService,
    FollowsService,
    StudentHomeService,
    LessonsService,
    LessonProgressService,
    DashboardService,
  ],
})
export class LessonsModule {}

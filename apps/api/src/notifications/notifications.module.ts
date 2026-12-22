import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';
import { FlashcardReminderWorker } from './flashcard-reminder.worker.js';
@Module({ imports: [PrismaModule], controllers: [NotificationsController], providers: [NotificationsService, FlashcardReminderWorker] })
export class NotificationsModule {}

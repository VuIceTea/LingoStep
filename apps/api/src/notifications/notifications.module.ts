import { AdminCampaignsController } from './admin-campaigns.controller.js';
import { CampaignWorker } from './campaign.worker.js';
import { AdminCampaignsService } from './admin-campaigns.service.js';
import { PushDevicesController } from './push-devices.controller.js';
import { PushDevicesService } from './push-devices.service.js';
import { PushDeliveryService } from './push-delivery.service.js';
import { PushDeliveryWorker } from './push-delivery.worker.js';
import { AdminPushDeliveriesController } from './admin-push-deliveries.controller.js';
import { AdminPushDeliveriesService } from './admin-push-deliveries.service.js';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';
import { FlashcardReminderWorker } from './flashcard-reminder.worker.js';
import { NotificationLiveService } from './notification-live.service.js';
@Module({
  exports: [NotificationLiveService],
  imports: [PrismaModule],
  controllers: [
    AdminCampaignsController,
    NotificationsController,
    PushDevicesController,
    AdminPushDeliveriesController,
  ],
  providers: [
    CampaignWorker,
    AdminCampaignsService,
    NotificationLiveService,
    AdminPushDeliveriesService,
    NotificationsService,
    FlashcardReminderWorker,
    PushDevicesService,
    PushDeliveryService,
    PushDeliveryWorker,
  ],
})
export class NotificationsModule {}

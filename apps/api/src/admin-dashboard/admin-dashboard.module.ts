import { EmailsController } from './emails.controller.js';
import { ContactsController, ContactFormController } from './contacts.controller.js';
import { ContactsService } from './contacts.service.js';
import {AdminReviewsController,CourseReviewsController} from './course-reviews.controller.js';
import {CourseReviewsService} from './course-reviews.service.js';
import {
  AdminSupportController,
  StudentSupportController,
} from './support.controller.js';
import { SupportService } from './support.service.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { FaqController } from './faq.controller.js';
import { FaqService } from './faq.service.js';
import { ContentPagesController } from './content-pages.controller.js';
import { ContentPagesService } from './content-pages.service.js';
import { HomepageController } from './homepage.controller.js';
import { VouchersController } from './vouchers.controller.js';
import { VouchersService } from './vouchers.service.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';
import { AnalyticsController } from './analytics.controller.js';
import { AnalyticsService } from './analytics.service.js';
import { AdminEnrollmentsController } from './admin-enrollments.controller.js';
import { AdminEnrollmentsService } from './admin-enrollments.service.js';
import { AssignmentsController } from './assignments.controller.js';
import { AssignmentsService } from './assignments.service.js';
import { PermissionsController } from './permissions.controller.js';
import { PermissionsService } from './permissions.service.js';
import { SettingsController } from './settings.controller.js';
import { SettingsService } from './settings.service.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AdminDashboardController } from './admin-dashboard.controller.js';
import { AdminDashboardService } from './admin-dashboard.service.js';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuditInterceptor } from './audit.interceptor.js';
import { AuditController } from './audit.controller.js';
import { BackupController } from './backup.controller.js';
import { BackupService } from './backup.service.js';
import { MonitorController } from './monitor.controller.js';
import { OperationsController } from './operations.js';
import { MonitorService } from './monitor.service.js';
import { MediaModule } from '../media/media.module.js';
import { StorageService } from './storage.service.js';
import { StorageController } from './storage.controller.js';
import { AuthModule } from '../auth/auth.module.js';
import { AdminSessionsController } from './admin-sessions.controller.js';
import { AdminSessionsService } from './admin-sessions.service.js';
@Module({
  imports: [NotificationsModule, AuthModule, PrismaModule, MediaModule],
  controllers: [OperationsController,
    EmailsController, ContactsController, ContactFormController,
    AdminReviewsController, CourseReviewsController,
    AdminSupportController,
    StudentSupportController,
    FaqController,
    ContentPagesController,
    HomepageController,
    AdminSessionsController,
    StorageController,
    MonitorController,
    BackupController,
    AuditController,
    OrdersController,
    VouchersController,
    AnalyticsController,
    AdminEnrollmentsController,
    AssignmentsController,
    PermissionsController,
    AdminDashboardController,
    ReportsController,
    SettingsController,
  ],
  providers: [
    ContactsService,
    CourseReviewsService,
    SupportService,
    FaqService,
    ContentPagesService,
    AdminSessionsService,
    StorageService,
    MonitorService,
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
    BackupService,
    OrdersService,
    VouchersService,
    AnalyticsService,
    AdminEnrollmentsService,
    AssignmentsService,
    PermissionsService,
    AdminDashboardService,
    ReportsService,
    SettingsService,
  ],
})
export class AdminDashboardModule {}

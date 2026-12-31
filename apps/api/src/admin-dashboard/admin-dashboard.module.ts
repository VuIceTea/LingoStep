import {VouchersController} from './vouchers.controller.js';
import {VouchersService} from './vouchers.service.js';
import {OrdersController} from './orders.controller.js';
import {OrdersService} from './orders.service.js';
import {AnalyticsController} from './analytics.controller.js';
import {AnalyticsService} from './analytics.service.js';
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
@Module({
  imports: [PrismaModule],
  controllers: [
    OrdersController,VouchersController,
    AnalyticsController,
    AdminEnrollmentsController,
    AssignmentsController,
    PermissionsController,
    AdminDashboardController,
    ReportsController,
    SettingsController,
  ],
  providers: [
    OrdersService,VouchersService,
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

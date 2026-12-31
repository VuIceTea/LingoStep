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
    AdminDashboardController,
    ReportsController,
    SettingsController,
  ],
  providers: [AdminDashboardService, ReportsService, SettingsService],
})
export class AdminDashboardModule {}

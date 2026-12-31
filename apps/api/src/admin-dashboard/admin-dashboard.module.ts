import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AdminDashboardController } from './admin-dashboard.controller.js';
import { AdminDashboardService } from './admin-dashboard.service.js';
@Module({
  imports: [PrismaModule],
  controllers: [AdminDashboardController, ReportsController],
  providers: [AdminDashboardService, ReportsService],
})
export class AdminDashboardModule {}

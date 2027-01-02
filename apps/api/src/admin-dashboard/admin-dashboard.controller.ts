import { Controller, Get, Header, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiTags, ApiQuery } from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { dashboardQuery, type DashboardQuery } from './dto/dashboard.dto.js';
import { AdminDashboardService } from './admin-dashboard.service.js';
@ApiTags('Admin - Dashboard')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('admin/dashboard')
export class AdminDashboardController {
  constructor(private service: AdminDashboardService) {}
  @Get('navigation')
  @Header('Cache-Control', 'private, no-store')
  async navigation(
    @CurrentUser() me: CurrentAccount,
    @Query('search') search?: string,
  ) {
    const keys = me.dashboardGrants ?? [];
    // Keep indices in sync with the Admin sidebar. API authorization stays in RolesGuard.
    const required = [
      'dashboard',
      'users.read',
      'course.read',
      'test.read',
      'test.read',
      'bank.edit',
      'cards.manage',
      'cert.issue',
      'media.read',
      'notice.send',
      'report.read',
      'settings',
      'test.read',
      'permissions',
      'assignments',
      'enrollments',
      'dashboard',
      'orders',
      'orders',
      'orders',
      'audit',
      'settings',
      'dashboard',
      'permissions',
      'permissions',
      'settings',
      'settings',
      'settings',
      'report.read',
      'report.read',
      'report.read',
      'settings',
    ];
    return {
      name: me.displayName,
      adminSections: required.flatMap((key, i) =>
        keys.includes(key) ? [i] : [],
      ),
      ...(await this.service.navigation(7, keys, search === '1')),
    };
  }
  @Get()
  @ApiQuery({ name: 'days', enum: ['7', '30', '90'], required: false })
  @Header('Cache-Control', 'private, no-store')
  async overview(
    @CurrentUser() me: CurrentAccount,
    @Query({ schema: dashboardQuery }) query: DashboardQuery,
  ) {
    return {
      name: me.displayName,
      ...(await this.service.overview(Number(query.days))),
    };
  }
}

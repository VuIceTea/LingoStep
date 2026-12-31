import { Controller, Get, Post, Body, Header } from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { ReportsService } from './reports.service.js';
import { decisionSchema, type Decision } from './dto/report.dto.js';
@ApiBearerAuth()
@ApiTags('Admin - Reports')
@Roles(Role.ADMIN)
@Controller('admin/reports')
export class ReportsController {
  constructor(private reports: ReportsService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Danh sách báo cáo vi phạm' })
  list() {
    return this.reports.list();
  }
  @Post()
  @ApiOperation({ summary: 'Tiếp nhận và xử lý báo cáo' })
  save(
    @CurrentUser() user: CurrentAccount,
    @Body({ schema: decisionSchema }) body: Decision,
  ) {
    return this.reports.save(user.id, body);
  }
}

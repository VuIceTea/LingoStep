import { Controller, Get, Post, Body, Header } from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { AdminCampaignsService } from './admin-campaigns.service.js';
import { campaignSchema, type CampaignInput } from './dto/campaign.dto.js';
@ApiBearerAuth()
@ApiTags('Admin - Notifications')
@Roles(Role.ADMIN)
@Controller('admin/notifications')
export class AdminCampaignsController {
  constructor(private campaigns: AdminCampaignsService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Thông báo, nhóm học viên và kết quả gửi' })
  list() {
    return this.campaigns.list();
  }
  @Post()
  @ApiOperation({ summary: 'Lưu nháp, gửi, đặt hoặc hủy lịch thông báo' })
  save(
    @CurrentUser() user: CurrentAccount,
    @Body({ schema: campaignSchema }) body: CampaignInput,
  ) {
    return this.campaigns.save(user.id, body);
  }
}

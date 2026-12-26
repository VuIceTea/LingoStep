import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { updateNotificationSettingsSchema, type UpdateNotificationSettingsDto } from './dto/notification-settings.dto.js';
import { notificationQuerySchema, type NotificationQuery } from './dto/notifications.dto.js';
import { pushEnabled, vapidConfig } from './push-config.js';
import { NotificationsService } from './notifications.service.js';

import { NotificationLiveService } from './notification-live.service.js';
@ApiTags('Notifications')
@ApiBearerAuth()
@Roles(Role.STUDENT)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService, private readonly live: NotificationLiveService) {}
  @Post('live-ticket')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({summary: 'Cấp vé WebSocket dùng một lần, có hiệu lực 15 giây'})
  liveTicket(@CurrentUser() user: CurrentAccount) { return this.live.issue(user); }
  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Danh sách thông báo cá nhân' })
  list(@CurrentUser() user: CurrentAccount, @Query({ schema: notificationQuerySchema }) query: NotificationQuery) {
    return this.notifications.list(user.id, query);
  }
  @Get('push-config')
  @Header('Cache-Control', 'private, no-store')
  pushConfig() {
    return { enabled: pushEnabled(), vapidPublicKey: vapidConfig()?.publicKey ?? null };
  }
  @Get('settings')
  @Header('Cache-Control', 'private, no-store')
  settings(@CurrentUser() user: CurrentAccount) { return this.notifications.settings(user.id); }
  @Patch('settings')
  updateSettings(@CurrentUser() user: CurrentAccount,
    @Body({ schema: updateNotificationSettingsSchema }) dto: UpdateNotificationSettingsDto) {
    return this.notifications.updateSettings(user.id, dto);
  }
  @Patch('read-all')
  @ApiOperation({ summary: 'Đánh dấu tất cả thông báo đã đọc' })
  readAll(@CurrentUser() user: CurrentAccount) { return this.notifications.markAllRead(user.id); }
  @Patch(':id/read')
  @ApiOperation({ summary: 'Đánh dấu một thông báo đã đọc' })
  read(@CurrentUser() user: CurrentAccount, @Param('id', ParseUUIDPipe) id: string) {
    return this.notifications.markRead(user.id, id);
  }
}

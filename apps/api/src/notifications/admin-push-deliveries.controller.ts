import { Body, Controller, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { AdminPushDeliveriesService } from './admin-push-deliveries.service.js';
import { deliveryQuerySchema, retryDeliverySchema, type DeliveryQuery, type RetryDeliveryDto } from './dto/admin-push-deliveries.dto.js';

@ApiTags('Admin Push Deliveries')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('admin/push-deliveries')
export class AdminPushDeliveriesController {
  constructor(private readonly deliveries: AdminPushDeliveriesService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@Query({ schema: deliveryQuerySchema }) query: DeliveryQuery) { return this.deliveries.list(query); }
  @Get('stats')
  @Header('Cache-Control', 'private, no-store')
  stats() { return this.deliveries.stats(); }
  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  get(@Param('id', ParseUUIDPipe) id: string) { return this.deliveries.get(id); }
  @Post(':id/retry')
  @HttpCode(200)
  @ApiOperation({ summary: 'Đưa lượt gửi thất bại còn hiệu lực vào hàng đợi lại' })
  retry(@CurrentUser() user: CurrentAccount, @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: retryDeliverySchema }) dto: RetryDeliveryDto) {
    return this.deliveries.retry(user.id, id, dto);
  }
}

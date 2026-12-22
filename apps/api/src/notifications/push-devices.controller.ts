import { Body, Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { registerPushDeviceSchema, type RegisterPushDeviceDto } from './dto/push-device.dto.js';
import { PushDevicesService } from './push-devices.service.js';

@ApiTags('Push Devices')
@ApiBearerAuth()
@Roles(Role.STUDENT)
@Controller('notifications/devices')
export class PushDevicesController {
  constructor(private readonly devices: PushDevicesService) {}
  @Post()
  @ApiOperation({ summary: 'Đăng ký hoặc cập nhật thiết bị nhận push' })
  register(@CurrentUser() user: CurrentAccount,
    @Body({ schema: registerPushDeviceSchema }) dto: RegisterPushDeviceDto) {
    return this.devices.register(user.id, dto);
  }
  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@CurrentUser() user: CurrentAccount) { return this.devices.list(user.id); }
  @Delete(':id')
  @HttpCode(204)
  unregister(@CurrentUser() user: CurrentAccount, @Param('id', ParseUUIDPipe) id: string) {
    return this.devices.unregister(user.id, id);
  }
}

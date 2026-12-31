import { Controller, Get, Post, Body, Header } from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { PermissionsService } from './permissions.service.js';
import {
  permissionsSchema,
  type PermissionInput,
} from './dto/permissions.dto.js';
@ApiBearerAuth()
@ApiTags('Admin - Permissions')
@Roles(Role.ADMIN)
@Controller('admin/permissions')
export class PermissionsController {
  constructor(private permissions: PermissionsService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Vai trò, tài khoản và quyền' })
  list() {
    return this.permissions.list();
  }
  @Get('workspace')
  @Roles(Role.TEACHER)
  @Header('Cache-Control', 'private, no-store')
  workspace(@CurrentUser() user: CurrentAccount) {
    return this.permissions.workspace(user);
  }
  @Post()
  @ApiOperation({ summary: 'Cập nhật quyền' })
  save(
    @CurrentUser() user: CurrentAccount,
    @Body({ schema: permissionsSchema }) body: PermissionInput,
  ) {
    return this.permissions.save(user, body);
  }
}

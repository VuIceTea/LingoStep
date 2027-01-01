import { Controller, Body, Post, Get, Header } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { AdminSessionsService } from './admin-sessions.service.js';
import { revokeSession } from './dto/admin-sessions.dto.js';
@Roles(Role.ADMIN)
@Controller('admin/sessions')
export class AdminSessionsController {
  constructor(private service: AdminSessionsService) {}
  @Get() @Header('Cache-Control', 'private, no-store') list(
    @CurrentUser() me: CurrentAccount,
  ) {
    return this.service.list(me);
  }
  @Post() revoke(
    @CurrentUser() me: CurrentAccount,
    @Body({ schema: revokeSession }) body: { id: string },
  ) {
    return this.service.revoke(me, body.id);
  }
}

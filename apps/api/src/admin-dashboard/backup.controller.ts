import { Controller, Get, Header, Body, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { command, type Command } from './dto/backup.dto.js';
import { BackupService } from './backup.service.js';
@Roles(Role.ADMIN)
@Controller('admin/backups')
export class BackupController {
  constructor(private service: BackupService) {}
  @Get() @Header('Cache-Control', 'private, no-store') list() {
    return this.service.list();
  }
  @Post() save(
    @CurrentUser() me: CurrentAccount,
    @Body({ schema: command }) input: Command,
  ) {
    return this.service.execute(input, me.displayName);
  }
}

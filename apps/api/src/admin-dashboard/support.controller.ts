import { Body, Controller, Get, Header, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { SupportService, studentInput, adminInput } from './support.service.js';
import type { z } from 'zod';
@Roles(Role.ADMIN)
@Controller('admin/support')
export class AdminSupportController {
  constructor(private service: SupportService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  list() {
    return this.service.list();
  }
  @Post() save(
    @CurrentUser() me: CurrentAccount,
    @Body({ schema: adminInput }) data: z.infer<typeof adminInput>,
  ) {
    return this.service.admin(me.id, data);
  }
}
@Roles(Role.STUDENT)
@Controller('me/support')
export class StudentSupportController {
  constructor(private service: SupportService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@CurrentUser() me: CurrentAccount) {
    return this.service.list(me.id);
  }
  @Post() save(
    @CurrentUser() me: CurrentAccount,
    @Body({ schema: studentInput }) data: z.infer<typeof studentInput>,
  ) {
    return this.service.student(me.id, data);
  }
}

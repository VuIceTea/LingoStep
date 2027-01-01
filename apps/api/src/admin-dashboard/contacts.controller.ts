import { Controller, Body, Get, Post, Header } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import type { z } from 'zod';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import {
  ContactsService,
  contactForm,
  updateContact,
} from './contacts.service.js';
@Controller('contacts')
export class ContactFormController {
  constructor(private service: ContactsService) {}
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post()
  create(@Body({ schema: contactForm }) data: z.infer<typeof contactForm>) {
    return this.service.create(data);
  }
}
@Controller('admin/contacts')
@Roles(Role.ADMIN)
export class ContactsController {
  constructor(private service: ContactsService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  list() {
    return this.service.list();
  }
  @Post() update(
    @CurrentUser() me: CurrentAccount,
    @Body({ schema: updateContact }) data: z.infer<typeof updateContact>,
  ) {
    return this.service.update(me, data);
  }
}

import { Body, Controller, Get, Header, Post } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { FaqService, faqInput } from './faq.service.js';
import type { z } from 'zod';
@Controller()
export class FaqController {
  constructor(private faq: FaqService) {}
  @Public()
  @Get('faq')
  @Header('Cache-Control', 'no-store')
  visible() {
    return this.faq.visible();
  }
  @Roles(Role.ADMIN)
  @Get('admin/faq')
  @Header('Cache-Control', 'private, no-store')
  list() {
    return this.faq.read();
  }
  @Roles(Role.ADMIN)
  @Post('admin/faq')
  save(@Body({ schema: faqInput }) data: z.infer<typeof faqInput>) {
    return this.faq.save(data);
  }
}

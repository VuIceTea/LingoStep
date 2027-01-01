import { Body, Controller, Get, Header, Param, Post } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { ContentPagesService, pageInput } from './content-pages.service.js';
import type { z } from 'zod';
@Controller()
export class ContentPagesController {
  constructor(private pages: ContentPagesService) {}
  @Public()
  @Get('content-pages')
  @Header('Cache-Control', 'no-store')
  footer() {
    return this.pages.footer();
  }
  @Public()
  @Get('content-pages/:slug')
  @Header('Cache-Control', 'no-store')
  read(@Param('slug') slug: string) {
    return this.pages.read(slug);
  }
  @Roles(Role.ADMIN)
  @Get('admin/content-pages')
  @Header('Cache-Control', 'private, no-store')
  list() {
    return this.pages.list();
  }
  @Roles(Role.ADMIN)
  @Post('admin/content-pages')
  save(@Body({ schema: pageInput }) data: z.infer<typeof pageInput>) {
    return this.pages.save(data);
  }
}

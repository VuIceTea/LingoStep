import { Body, Controller, Get, Post, Header } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { SettingsService } from './settings.service.js';
import { siteSchema, type SiteInput } from './dto/settings.dto.js';
@ApiTags('Website')
@Controller()
export class SettingsController {
  constructor(private service: SettingsService) {}
  @Public()
  @Get('website-settings')
  @Header('Cache-Control', 'no-store')
  publicSite() {
    return this.service.read();
  }
  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Get('admin/settings')
  @Header('Cache-Control', 'private, no-store')
  read() {
    return this.service.read();
  }
  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Post('admin/settings')
  save(@Body({ schema: siteSchema }) body: SiteInput) {
    return this.service.save(body);
  }
}

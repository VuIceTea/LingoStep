import { Body, Controller, Get, Post, HttpCode } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { CurrentAccount } from './jwt-auth.provider.js';
import { SettingsService } from './settings.service.js';
import {
  changeSchema,
  profileSchema,
  revokeSchema,
  type ChangeDto,
  type ProfileDto,
  type RevokeDto,
} from './dto/settings.dto.js';
import {
  exchangeSchema,
  providerSchema,
  type Provider,
  type ExchangeDto,
} from './dto/social-login.dto.js';
@Controller('me/settings')
@ApiBearerAuth()
@ApiTags('Account settings')
export class SettingsController {
  constructor(private service: SettingsService) {}
  @Get() read(@CurrentUser() u: CurrentAccount) {
    return this.service.read(u);
  }
  @Post('profile') @HttpCode(204) save(
    @CurrentUser() u: CurrentAccount,
    @Body({ schema: profileSchema }) d: ProfileDto,
  ) {
    return this.service.save(u, d);
  }
  @Post('password')
  @HttpCode(204)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  password(
    @CurrentUser() u: CurrentAccount,
    @Body({ schema: changeSchema }) d: ChangeDto,
  ) {
    return this.service.password(u, d);
  }
  @Post('revoke') @HttpCode(200) revoke(
    @CurrentUser() u: CurrentAccount,
    @Body({ schema: revokeSchema }) d: RevokeDto,
  ) {
    return this.service.revoke(u, d.id);
  }
  @Post('link') @HttpCode(204) link(
    @CurrentUser() u: CurrentAccount,
    @Body({ schema: exchangeSchema }) d: ExchangeDto,
  ) {
    return this.service.link(u, d);
  }
  @Post('unlink') @HttpCode(204) unlink(
    @CurrentUser() u: CurrentAccount,
    @Body({ schema: exchangeSchema.pick({ provider: true }) })
    d: { provider: Provider },
  ) {
    return this.service.unlink(u, d.provider);
  }
}

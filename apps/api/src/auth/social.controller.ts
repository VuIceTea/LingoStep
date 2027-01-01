import {UseGuards} from '@nestjs/common';
import {LoginIpGuard} from './login-protection.js';
import {Req} from '@nestjs/common';
import type {Request} from 'express';
import {loginContext,loginInfo} from './login-context.js';
import {
  Body,
  Get,
  Param,
  ServiceUnavailableException,
  Controller,
  HttpCode,
  Post,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { SocialService } from './social.service.js';
import { exchangeSchema, type ExchangeDto } from './dto/social-login.dto.js';
import { tokens } from './dto/auth.responses.js';

@ApiTags('Authentication')
@Controller('auth/social')
@Throttle({ default: { limit: 10, ttl: 60000 } })
export class SocialController {
  constructor(private readonly service: SocialService) {}
  @Public()
  @Get(':provider')
  config(@Param('provider') provider: string) {
    if (provider !== 'google' && provider !== 'facebook')
      throw new ServiceUnavailableException();
    const key = provider.toUpperCase();
    const clientId = process.env[key + '_CLIENT_ID']?.trim();
    if (!clientId || !process.env[key + '_CLIENT_SECRET']?.trim())
      throw new ServiceUnavailableException('Chưa cấu hình nhà cung cấp.');
    return { clientId };
  }
  @Public()
  @UseGuards(LoginIpGuard)
  @Post()
  @HttpCode(200)
  @ApiOkResponse({ standardSchema: tokens })
  exchange(@Body({ schema: exchangeSchema }) body: ExchangeDto,@Req() req:Request) {
    return loginContext.run(loginInfo(req,body.provider),()=>this.service.exchange(body,req.get('x-lingostep-device')));
  }
}

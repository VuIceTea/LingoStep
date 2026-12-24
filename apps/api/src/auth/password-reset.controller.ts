import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import { PasswordResetService } from './password-reset.service.js';
import {
  forgotSchema,
  resetSchema,
  type ForgotDto,
  type ResetDto,
} from './dto/password-reset.dto.js';

@ApiTags('Authentication')
@Controller('auth')
@Throttle({ default: { limit: 5, ttl: 60000 } })
export class PasswordResetController {
  constructor(private readonly service: PasswordResetService) {}
  @Post('forgot')
  @Public()
  @HttpCode(202)
  forgot(@Body({ schema: forgotSchema }) dto: ForgotDto) {
    return this.service.request(dto.email);
  }
  @Post('reset')
  @Public()
  @HttpCode(204)
  reset(@Body({ schema: resetSchema }) dto: ResetDto) {
    return this.service.reset(dto);
  }
}

import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { CurrentAccount } from './jwt-auth.provider.js';
import { EmailVerificationService } from './email-verification.service.js';
import { verifyEmailSchema, type VerifyEmailDto } from './dto/verify-email.dto.js';
import { emailVerificationRequestResponse, emailVerificationResponse } from './dto/email-verification.responses.js';

@ApiTags('Email verification')
@Controller()
export class EmailVerificationController {
  constructor(private readonly verification: EmailVerificationService) {}

  @Post('me/email-verification')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Gửi liên kết xác minh đến email của tài khoản' })
  @ApiOkResponse({ standardSchema: emailVerificationRequestResponse })
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  request(@CurrentUser() user: CurrentAccount) { return this.verification.request(user.id); }

  @Public()
  @Post('auth/verify-email')
  @HttpCode(200)
  @ApiOperation({ summary: 'Xác nhận email bằng liên kết dùng một lần' })
  @ApiOkResponse({ standardSchema: emailVerificationResponse })
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  verify(@Body({ schema: verifyEmailSchema }) dto: VerifyEmailDto) { return this.verification.verify(dto.token); }
}

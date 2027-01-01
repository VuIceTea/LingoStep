import {UseGuards} from '@nestjs/common';
import {LoginIpGuard} from './login-protection.js';
import {Req} from '@nestjs/common';
import type {Request} from 'express';
import {loginContext,loginInfo} from './login-context.js';
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service.js';
import type { RegisterDto } from './dto/register.dto.js';
import { registerSchema } from './dto/register.dto.js';
import { CurrentUser, Public } from '@nestjs/authentication';
import { loginSchema, type LoginDto } from './dto/login.dto.js';
import {
  type RefreshTokenDto,
  refreshTokenSchema,
} from './dto/refresh-token.dto.js';
import { type CurrentAccount } from './jwt-auth.provider.js';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  badRequest,
  errorResponse,
  unauthorized,
} from '../common/dto/error-responses.js';
import { registeredAccount, tokens, sessions } from './dto/auth.responses.js';
const invalidRefreshBody = badRequest('Cần truyền refreshToken hợp lệ.', [
  'refreshToken: Too small: expected string to have >=1 characters',
]);

@ApiTags('Authentication')
@Throttle({ default: { limit: 30, ttl: 60000 } })
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseGuards(LoginIpGuard)
  @Post('register')
  @ApiOperation({
    summary: 'Đăng ký tài khoản',
  })
  @ApiCreatedResponse({
    description: 'Đăng ký tài khoản thành công.',
    standardSchema: registeredAccount,
  })
  @ApiBadRequestResponse(
    badRequest('Dữ liệu đăng ký không hợp lệ.', [
      'email: Invalid email address',
    ]),
  )
  @ApiConflictResponse(
    errorResponse('Email đã được đăng ký.', {
      statusCode: 409,
      error: 'Conflict',
      message: 'Email đã được đăng ký.',
    }),
  )
  register(@Body({ schema: registerSchema }) dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseGuards(LoginIpGuard)
  @Post('login')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Đăng nhập tài khoản',
    description:
      'Xác thực email và mật khẩu, trả về access token và refresh token',
  })
  @ApiOkResponse({
    description: 'Đăng nhập thành công.',
    standardSchema: tokens,
  })
  @ApiBadRequestResponse(
    badRequest('Dữ liệu đăng nhập không hợp lệ.', [
      'email: Invalid email address',
    ]),
  )
  @ApiUnauthorizedResponse(
    errorResponse('Email hoặc mật khẩu không đúng.', {
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Email hoặc mật khẩu không đúng.',
    }),
  )
  login(@Body({ schema: loginSchema }) dto: LoginDto,@Req() req:Request) {
    return loginContext.run(loginInfo(req,'password'),()=>this.authService.login(dto,req.get('x-lingostep-device')));
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Làm mới token',
  })
  @ApiOkResponse({
    description: 'Đã cấp cặp token mới.',
    standardSchema: tokens,
  })
  @ApiBadRequestResponse(invalidRefreshBody)
  @ApiUnauthorizedResponse(
    errorResponse(
      'Refresh token không còn hợp lệ hoặc tài khoản đã bị vô hiệu hóa.',
      {
        statusCode: 401,
        error: 'Unauthorized',
        message: 'Refresh token invalid',
      },
    ),
  )
  refresh(@Body({ schema: refreshTokenSchema }) dto: RefreshTokenDto) {
    return this.authService.refresh(dto);
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Đăng xuất phiên hiện tại',
  })
  @ApiNoContentResponse({
    description: 'Đã xử lý yêu cầu đăng xuất phiên hiện tại.',
  })
  @ApiBadRequestResponse(invalidRefreshBody)
  logout(@Body({ schema: refreshTokenSchema }) dto: RefreshTokenDto) {
    return this.authService.logout(dto);
  }

  @ApiBearerAuth()
  @Post('logout-all')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Đăng xuất khỏi tất cả thiết bị',
  })
  @ApiNoContentResponse({
    description: 'Đã thu hồi các phiên đăng nhập trên tất cả thiết bị.',
  })
  @ApiUnauthorizedResponse(unauthorized)
  logoutAll(@CurrentUser() user: CurrentAccount) {
    return this.authService.logoutAll(user.id);
  }

  @ApiBearerAuth()
  @Get('sessions')
  @ApiOperation({
    summary: 'Lấy danh sách phiên đăng nhập',
  })
  @ApiOkResponse({
    description: 'Danh sách phiên đang hoạt động, mới nhất trước.',
    standardSchema: sessions,
  })
  @ApiUnauthorizedResponse(unauthorized)
  getSession(@CurrentUser() user: CurrentAccount) {
    return this.authService.getSessions(user.id);
  }
}

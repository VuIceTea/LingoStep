import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import type { RegisterDto } from './dto/register.dto.js';
import { registerSchema } from './dto/register.dto.js';
import { CurrentUser, Public } from '@nestjs/authentication';
import { loginSchema, type LoginDto } from './dto/login.dto.js';
import { type RefreshTokenDto, refreshTokenSchema } from './dto/refresh-token.dto.js';
import { type CurrentAccount } from './jwt-auth.provider.js';
import { ApiTags } from '@nestjs/swagger';

@ApiTags('authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) { }

  @Public()
  @Post('register')
  register(@Body({ schema: registerSchema }) dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  login(@Body({ schema: loginSchema }) dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body({ schema: refreshTokenSchema }) dto: RefreshTokenDto,) {
    return this.authService.refresh(dto)
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  logout(@Body({ schema: refreshTokenSchema }) dto: RefreshTokenDto) {
    return this.authService.logout(dto)
  }

  @Post('logout-all')
  @HttpCode(204)
  logoutAll(@CurrentUser() user: CurrentAccount) {
    return this.authService.logoutAll(user.id)
  }

  @Get('sessions')
  getSession(@CurrentUser() user: CurrentAccount) {
    return this.authService.getSessions(user.id)
  }
}

import { Controller, Get, Header, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { CredentialsService } from './credentials.service.js';

const codeSchema = z.string().regex(/^[A-Za-z0-9_-]{32}$/);
@ApiTags('Credentials')
@Controller('credentials')
export class CredentialsController {
  constructor(private readonly credentials: CredentialsService) {}
  @Post('enrollments/:id')
  @Roles(Role.STUDENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cấp chứng chỉ cho đăng ký khóa học đủ điều kiện' })
  issue(@CurrentUser() user: CurrentAccount, @Param('id', ParseUUIDPipe) id: string) {
    return this.credentials.issue(user.id, id);
  }
  @Get('mine')
  @Roles(Role.STUDENT)
  @ApiBearerAuth()
  @Header('Cache-Control', 'private, no-store')
  mine(@CurrentUser() user: CurrentAccount) { return this.credentials.mine(user.id); }
  @Public()
  @Get('verify/:code')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Xác minh chữ ký và trạng thái chứng chỉ' })
  verify(@Param('code', { schema: codeSchema }) code: string) { return this.credentials.verify(code); }
}

import { CurrentUser } from '@nestjs/authentication';
import { Controller, Get } from '@nestjs/common';
import type { CurrentAccount } from './jwt-auth.provider.js';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { unauthorized } from '../common/swagger/error-responses.js';
import { currentAccount } from './dto/auth.responses.js';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('me')
export class MeController {
  @Get()
  @ApiOperation({
    summary: 'Lấy thông tin tài khoản hiện tại',
  })
  @ApiOkResponse({
    description: 'Thông tin tài khoản đang đăng nhập.',
    standardSchema: currentAccount,
  })
  @ApiUnauthorizedResponse(unauthorized)
  getMe(@CurrentUser() user: CurrentAccount) {
    return user;
  }
}

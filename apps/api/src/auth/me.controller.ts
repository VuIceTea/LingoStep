import { PrismaService } from '../prisma/prisma.service.js';
import { CurrentUser } from '@nestjs/authentication';
import { Controller, Get, Headers } from '@nestjs/common';
import type { CurrentAccount } from './jwt-auth.provider.js';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { unauthorized } from '../common/dto/error-responses.js';
import { currentAccount } from './dto/auth.responses.js';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('me')
export class MeController {
  constructor(private db: PrismaService) {}
  @Get()
  @ApiOperation({
    summary: 'Lấy thông tin tài khoản hiện tại',
  })
  @ApiOkResponse({
    description: 'Thông tin tài khoản đang đăng nhập.',
    standardSchema: currentAccount,
  })
  @ApiUnauthorizedResponse(unauthorized)
  async getMe(
    @CurrentUser() user: CurrentAccount,
    @Headers('user-agent') agent = '',
  ) {
    if (user.sessionKey && agent) {
      const browser = /Edg/.test(agent)
        ? 'Edge'
        : /Firefox/.test(agent)
          ? 'Firefox'
          : /Chrome/.test(agent)
            ? 'Chrome'
            : /Safari/.test(agent)
              ? 'Safari'
              : 'Trình duyệt';
      const os = /Android/.test(agent)
        ? 'Android'
        : /iPhone|iPad/.test(agent)
          ? 'iOS'
          : /Windows/.test(agent)
            ? 'Windows'
            : /Macintosh/.test(agent)
              ? 'macOS'
              : /Linux/.test(agent)
                ? 'Linux'
                : '';
      await this.db.session.updateMany({
        where: { user_id: user.id, session_key: user.sessionKey, device: null },
        data: { device: [browser, os].filter(Boolean).join(' · ') },
      });
    }
    return user;
  }
}

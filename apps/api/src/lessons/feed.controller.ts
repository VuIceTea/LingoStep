import { Body, Controller, Get, Header, Put, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import {
  feedQuery,
  cheerSchema,
  type FeedQuery,
  type Cheer,
} from './dto/feed.dto.js';
import { FeedService } from './feed.service.js';

@ApiBearerAuth()
@ApiTags('Learning Dashboard')
@Roles(Role.STUDENT)
@Controller('me/feed')
export class FeedController {
  constructor(private readonly feed: FeedService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Hoạt động học tập của học viên đang theo dõi' })
  list(
    @CurrentUser() me: CurrentAccount,
    @Query({ schema: feedQuery }) query: FeedQuery,
  ) {
    return this.feed.list(me.id, query);
  }

  @Put('cheer')
  @ApiOperation({ summary: 'Gửi hoặc rút lời chúc mừng' })
  cheer(
    @CurrentUser() me: CurrentAccount,
    @Body({ schema: cheerSchema }) body: Cheer,
  ) {
    return this.feed.cheer(me.id, body);
  }
}

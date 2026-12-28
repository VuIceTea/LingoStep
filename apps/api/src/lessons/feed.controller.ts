import {
  Body,
  Controller,
  Get,
  Header,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import {
  feedQuery,
  commentQuery,
  commentSchema,
  type CommentQuery,
  type CommentInput,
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

  @Get('comments')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Xem thảo luận của một hoạt động' })
  comments(
    @CurrentUser() me: CurrentAccount,
    @Query({ schema: commentQuery }) query: CommentQuery,
  ) {
    return this.feed.comments(me.id, query);
  }

  @Post('comments')
  @ApiOperation({ summary: 'Bình luận hoặc trả lời trên bảng tin' })
  comment(
    @CurrentUser() me: CurrentAccount,
    @Body({ schema: commentSchema }) input: CommentInput,
  ) {
    return this.feed.comment(me.id, input);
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

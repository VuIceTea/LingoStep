import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import {
  sendSchema,
  readSchema,
  historyQuery,
  type SendInput,
  type ReadInput,
  type HistoryQuery,
} from './dto/messages.dto.js';
import { MessagesService } from './messages.service.js';

@ApiBearerAuth()
@ApiTags('Messages')
@Roles(Role.STUDENT)
@Controller('me/messages')
export class MessagesController {
  constructor(private readonly service: MessagesService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Hộp thư cá nhân' })
  inbox(@CurrentUser() me: CurrentAccount) {
    return this.service.inbox(me.id);
  }
  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Tin nhắn với một học viên' })
  history(
    @CurrentUser() me: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Query({ schema: historyQuery }) query: HistoryQuery,
  ) {
    return this.service.history(me.id, id.toLowerCase(), query.before);
  }
  @Post(':id')
  @ApiOperation({ summary: 'Gửi tin nhắn hoặc bài học' })
  send(
    @CurrentUser() me: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: sendSchema }) data: SendInput,
  ) {
    return this.service.send(me.id, id.toLowerCase(), data);
  }
  @Put(':id/read')
  @ApiOperation({ summary: 'Xác nhận đã đọc' })
  read(
    @CurrentUser() me: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: readSchema }) data: ReadInput,
  ) {
    return this.service.read(me.id, id.toLowerCase(), data.through);
  }
}

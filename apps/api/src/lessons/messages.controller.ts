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
  libraryQuery,
  type LibraryQuery,
  typingSchema,
  type TypingInput,
  sendSchema,
  readSchema,
  historyQuery,
  type SendInput,
  type ReadInput,
  type HistoryQuery,
} from './dto/messages.dto.js';
import { MessageActionsService } from './message-actions.service.js';
import { actionSchema, type MessageAction } from './dto/messages.dto.js';
import { MessagesService } from './messages.service.js';

@ApiBearerAuth()
@ApiTags('Messages')
@Roles(Role.STUDENT)
@Controller('me/messages')
export class MessagesController {
  constructor(
    private readonly service: MessagesService,
    private readonly actions: MessageActionsService,
  ) {}
  @Get(':id/library')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Tìm tin nhắn, tin ghim và tệp đã chia sẻ' })
  library(
    @CurrentUser() me: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Query({ schema: libraryQuery }) query: LibraryQuery,
  ) {
    return this.service.library(me.id, id.toLowerCase(), query);
  }
  @Put(':id/action')
  @ApiOperation({
    summary: 'Ghim, thả cảm xúc, thu hồi hoặc xóa tin nhắn phía tôi',
  })
  action(
    @CurrentUser() me: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: actionSchema }) input: MessageAction,
  ) {
    return this.actions.apply(me.id, id.toLowerCase(), input);
  }
  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Hộp thư cá nhân' })
  inbox(@CurrentUser() me: CurrentAccount) {
    return this.service.inbox(me.id);
  }
  @Get('unread')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Số tin nhắn chưa đọc theo người gửi' })
  unread(@CurrentUser() me: CurrentAccount) {
    return this.service.unread(me.id);
  }

  @Put(':id/typing')
  @ApiOperation({ summary: 'Cập nhật trạng thái đang nhập tạm thời' })
  typing(
    @CurrentUser() me: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: typingSchema }) input: TypingInput,
  ) {
    return this.service.typing(me.id, id.toLowerCase(), input.active);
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

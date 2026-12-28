import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Query,
  Header,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { ChatSafetyService } from './chat-safety.service.js';
import {
  policySchema,
  preferenceSchema,
  reportSchema,
  queueSchema,
  reviewSchema,
  type Policy,
  type Preference,
  type Report,
  type Review,
  type Queue,
} from './dto/chat-safety.dto.js';
@ApiBearerAuth()
@ApiTags('Messages')
@Roles(Role.STUDENT)
@Controller('me/chat-settings')
export class ChatSafetyController {
  constructor(private safety: ChatSafetyService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Quyền nhận tin và danh sách chặn, tắt thông báo' })
  settings(@CurrentUser() me: CurrentAccount) {
    return this.safety.settings(me.id);
  }
  @Put()
  @ApiOperation({ summary: 'Chọn người được phép nhắn tin' })
  policy(
    @CurrentUser() me: CurrentAccount,
    @Body({ schema: policySchema }) data: Policy,
  ) {
    return this.safety.policy(me.id, data);
  }
  @Put(':id')
  @ApiOperation({ summary: 'Chặn hoặc tắt thông báo hội thoại' })
  preference(
    @CurrentUser() me: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: preferenceSchema }) data: Preference,
  ) {
    return this.safety.preference(me.id, id.toLowerCase(), data);
  }
  @Post(':id/report')
  @ApiOperation({ summary: 'Báo cáo học viên hoặc tin nhắn nhận được' })
  report(
    @CurrentUser() me: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: reportSchema }) data: Report,
  ) {
    return this.safety.report(me.id, id.toLowerCase(), data);
  }
}
@ApiBearerAuth()
@ApiTags('Chat moderation')
@Roles(Role.ADMIN)
@Controller('admin/chat-reports')
export class ChatReportsController {
  constructor(private safety: ChatSafetyService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Danh sách báo cáo vi phạm' })
  list(@Query({ schema: queueSchema }) query: Queue) {
    return this.safety.list(query);
  }
  @Put(':id')
  @ApiOperation({ summary: 'Đánh dấu đã xử lý hoặc bác báo cáo' })
  review(
    @CurrentUser() me: CurrentAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: reviewSchema }) data: Review,
  ) {
    return this.safety.review(me.id, id, data);
  }
}

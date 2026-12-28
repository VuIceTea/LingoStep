import { Header, Param, ParseUUIDPipe } from '@nestjs/common';
import { privacySchema, type PrivacyDto } from './dto/privacy.dto.js';
import { Body, Controller, Get, Post, Put, HttpCode } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOkResponse,
  ApiOperation,
} from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import {
  goalSchema,
  titleChoiceSchema,
  type TitleChoiceDto,
  minuteSchema,
  studentHome,
  learningProfile,
  type GoalDto,
  type MinuteDto,
} from './dto/student-home.dto.js';
import { StudentHomeService } from './student-home.service.js';

@ApiBearerAuth()
@ApiTags('Learning Dashboard')
@Roles(Role.STUDENT)
@Controller('me/dashboard')
export class StudentHomeController {
  constructor(private readonly home: StudentHomeService) {}
  @Get('privacy')
  @Header('Cache-Control', 'private, no-store')
  privacy(@CurrentUser() user: CurrentAccount) {
    return this.home.privacy(user.id);
  }

  @Put('privacy')
  @ApiOperation({ summary: 'Cập nhật quyền riêng tư của hồ sơ học tập' })
  savePrivacy(@CurrentUser() user: CurrentAccount, @Body({ schema: privacySchema }) dto: PrivacyDto) {
    return this.home.privacy(user.id, dto);
  }

  @Get('public/me')
  @Header('Cache-Control', 'private, no-store')
  preview(@CurrentUser() user: CurrentAccount) {
    return this.home.publicProfile(user.id);
  }

  @Get('public/:id')
  @Header('Cache-Control', 'private, no-store')
  publicProfile(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: CurrentAccount) {
    return this.home.publicProfile(id.toLowerCase(), user.id);
  }

  @Get('profile')
  @ApiOkResponse({ standardSchema: learningProfile })
  @ApiOperation({ summary: 'Hồ sơ và thời gian học 30 ngày theo giờ Việt Nam' })
  profile(@CurrentUser() user: CurrentAccount) {
    return this.home.profile(user.id);
  }
  @Get('home')
  @ApiOkResponse({ standardSchema: studentHome })
  @ApiOperation({ summary: 'Trang chủ học viên theo giờ Việt Nam' })
  read(@CurrentUser() u: CurrentAccount) {
    return this.home.read(u.id);
  }
  @Put('title')
  @ApiOperation({ summary: 'Chọn danh hiệu đã mở khóa, gửi tier null để chọn tự động' })
  chooseTitle(
    @CurrentUser() user: CurrentAccount,
    @Body({ schema: titleChoiceSchema }) dto: TitleChoiceDto,
  ) {
    return this.home.chooseTitle(user.id, dto.tier);
  }

  @Put('goal')
  @ApiOperation({ summary: 'Đặt mục tiêu số phút học mỗi ngày' })
  goal(
    @CurrentUser() u: CurrentAccount,
    @Body({ schema: goalSchema }) dto: GoalDto,
  ) {
    return this.home.goal(u.id, dto.minutes);
  }
  @Post('minute')
  @HttpCode(204)
  @ApiOperation({ summary: 'Ghi nhận một phút xem bài hoặc ôn thẻ' })
  minute(
    @CurrentUser() u: CurrentAccount,
    @Body({ schema: minuteSchema }) dto: MinuteDto,
  ) {
    return this.home.minute(u.id, dto);
  }
}

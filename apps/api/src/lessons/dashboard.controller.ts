import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiOkResponse,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
} from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { forbidden, unauthorized } from '../common/dto/error-responses.js';
import {
  learningDashboard,
  myCoursesResponse,
} from './dto/dashboard.response.js';
import { DashboardService } from './dashboard.service.js';

@ApiTags('Learning Dashboard')
@ApiBearerAuth()
@Roles(Role.STUDENT)
@Controller('me/dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}
  @Get('courses')
  @ApiOperation({ summary: 'Khóa học của tôi, tiến độ và bài học tiếp theo' })
  @ApiOkResponse({ standardSchema: myCoursesResponse })
  @ApiUnauthorizedResponse(unauthorized)
  @ApiForbiddenResponse(forbidden)
  myCourses(@CurrentUser() user: CurrentAccount) {
    return this.dashboard.myCourses(user.id);
  }

  @Get()
  @ApiOperation({
    summary: 'Xem tổng quan học tập cá nhân',
    description:
      'Thống kê các khóa còn quyền truy cập. Hiển thị tối đa 5 khóa theo lần xem bài gần nhất hoặc ngày đăng ký nếu chưa xem.',
  })
  @ApiOkResponse({
    description: 'Thống kê, tiến độ và bài học đề xuất.',
    standardSchema: learningDashboard,
  })
  @ApiUnauthorizedResponse(unauthorized)
  @ApiForbiddenResponse(forbidden)
  getDashboard(@CurrentUser() user: CurrentAccount) {
    return this.dashboard.getDashboard(user.id);
  }
}

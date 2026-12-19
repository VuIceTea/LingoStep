import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBadRequestResponse, ApiBearerAuth, ApiConflictResponse, ApiCreatedResponse, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiParam, ApiTags, ApiUnauthorizedResponse, } from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { unauthorized } from '../common/swagger/error-responses.js';
import { courseAccess, enrollmentPage, enrollmentQuerySchema, enrollmentResponse, enrollSchema, type EnrollmentQueryDto, type EnrollDto, } from './dto/enrollment.dto.js';
import { EnrollmentsService } from './enrollments.service.js';

const courseParam = {
  name: 'courseId',
  description: 'ID khóa học',
  schema: { type: 'string', format: 'uuid' },
} as const;

@ApiTags('Enrollments')
@ApiBearerAuth()
@ApiUnauthorizedResponse(unauthorized)
@ApiForbiddenResponse({
  description: 'Chỉ dành cho tài khoản có vai trò học viên.',
})
@Roles(Role.STUDENT)
@Controller('enrollments')
export class EnrollmentsController {
  constructor(private readonly enrollments: EnrollmentsService) { }

  @Post()
  @ApiOperation({ summary: 'Đăng ký hoặc đăng ký lại khóa học' })
  @ApiCreatedResponse({
    description: 'Đã tham gia khóa học.',
    standardSchema: enrollmentResponse,
  })
  @ApiBadRequestResponse({ description: 'Dữ liệu đăng ký không hợp lệ.' })
  @ApiNotFoundResponse({
    description: 'Khóa học chưa mở đăng ký hoặc không tồn tại.',
  })
  @ApiConflictResponse({ description: 'Đã đăng ký hoặc dữ liệu vừa thay đổi.' })
  enroll(@CurrentUser() user: CurrentAccount, @Body({ schema: enrollSchema }) dto: EnrollDto) {
    return this.enrollments.enroll(user.id, dto.courseId);
  }

  @Get()
  @ApiOperation({ summary: 'Danh sách khóa học của tôi còn truy cập được' })
  @ApiOkResponse({
    description: 'Bao gồm khóa đang học và đã hoàn thành.',
    standardSchema: enrollmentPage,
  })
  @ApiBadRequestResponse({ description: 'Phân trang không hợp lệ.' })
  listMine(@CurrentUser() user: CurrentAccount, @Query({ schema: enrollmentQuerySchema }) query: EnrollmentQueryDto,) {
    return this.enrollments.listMine(user.id, query);
  }

  @Get(':courseId/access')
  @ApiOperation({ summary: 'Kiểm tra quyền học của tôi' })
  @ApiParam(courseParam)
  @ApiOkResponse({
    description: 'Quyền truy cập hiện tại.',
    standardSchema: courseAccess,
  })
  @ApiBadRequestResponse({ description: 'ID khóa học không hợp lệ.' })
  async access(@CurrentUser() user: CurrentAccount, @Param('courseId', ParseUUIDPipe) courseId: string,) {
    return { hasAccess: await this.enrollments.hasAccess(user.id, courseId) };
  }

  @Delete(':courseId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Hủy đăng ký đang hoạt động và giữ tiến độ' })
  @ApiParam(courseParam)
  @ApiNoContentResponse({ description: 'Đã hủy đăng ký.' })
  @ApiBadRequestResponse({ description: 'ID khóa học không hợp lệ.' })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy đăng ký đang hoạt động.',
  })
  cancel(@CurrentUser() user: CurrentAccount, @Param('courseId', ParseUUIDPipe) courseId: string,) {
    return this.enrollments.cancel(user.id, courseId);
  }
}

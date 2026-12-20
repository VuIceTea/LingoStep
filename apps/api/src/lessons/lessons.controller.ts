import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { unauthorized } from '../common/swagger/error-responses.js';
import { lessonSummary, studentLessonDetail } from './dto/lesson.responses.js';
import { ApiBearerAuth, ApiTags, ApiBadRequestResponse, ApiForbiddenResponse, ApiUnauthorizedResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiParam } from '@nestjs/swagger';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { LessonsService } from './lessons.service.js';

@ApiTags('Lessons')
@ApiBearerAuth()
@ApiUnauthorizedResponse(unauthorized)
@ApiForbiddenResponse({
  description: 'Chỉ học viên đang học hoặc đã hoàn thành được xem bài khi khóa học đã xuất bản và loại kỳ thi đang hoạt động.',
})
@ApiBadRequestResponse({
  description: 'ID khóa học hoặc bài học không hợp lệ.',
})
@Roles(Role.STUDENT)
@Controller('courses/:courseId/lessons')
export class LessonsController {
  constructor(private readonly lessonsService: LessonsService) { }

  @Get()
  @ApiOperation({ summary: 'Xem danh sách bài học theo thứ tự học' })
  @ApiParam({ name: 'courseId', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({
    description: 'Danh sách bài học chưa kèm nội dung.',
    standardSchema: lessonSummary.array(),
  })
  findAll(@CurrentUser() user: CurrentAccount, @Param('courseId', ParseUUIDPipe) courseId: string,
  ) {
    return this.lessonsService.findAll(user.id, courseId);
  }

  @Get(':lessonId')
  @ApiOperation({ summary: 'Xem nội dung bài học' })
  @ApiParam({ name: 'courseId', schema: { type: 'string', format: 'uuid' } })
  @ApiParam({ name: 'lessonId', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({
    description: 'Nội dung, media và đề luyện tập của bài học.',
    standardSchema: studentLessonDetail,
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy bài học trong khóa học này.',
  })
  findOne(@CurrentUser() user: CurrentAccount, @Param('courseId', ParseUUIDPipe) courseId: string, @Param('lessonId', ParseUUIDPipe) lessonId: string,) {
    return this.lessonsService.findOne(user.id, courseId, lessonId);
  }
}

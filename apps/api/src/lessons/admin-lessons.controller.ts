import { Body, Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { badRequest, errorResponse, forbidden, unauthorized, } from '../common/swagger/error-responses.js';
import { createLessonSchema, type CreateLessonDto, } from './dto/create-lesson.dto.js';
import { createdLesson } from './dto/lesson.responses.js';
import { LessonsService } from './lessons.service.js';

@ApiTags('Admin - Lessons')
@ApiBearerAuth()
@ApiUnauthorizedResponse(unauthorized)
@ApiForbiddenResponse(forbidden)
@Roles(Role.ADMIN)
@Controller('admin/courses/:courseId/lessons')
export class AdminLessonsController {
  constructor(private readonly lessonsService: LessonsService) { }

  @Post()
  @ApiOperation({
    summary: 'Tạo bài học trong khóa học',
    description:
      'Vị trí bắt đầu từ 1 và duy nhất trong khóa học. Đề luyện tập phải cùng loại kỳ thi và chưa lưu trữ.',
  })
  @ApiParam({
    name: 'courseId',
    description: 'ID khóa học',
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiCreatedResponse({
    description: 'Đã tạo bài học.',
    standardSchema: createdLesson,
  })
  @ApiBadRequestResponse(
    badRequest('ID khóa học hoặc nội dung bài học không hợp lệ.', [
      'contentMd: Nội dung bài học không được để trống.',
    ]),
  )
  @ApiNotFoundResponse(
    errorResponse('Không tìm thấy khóa học, media hoặc đề luyện tập.', {
      statusCode: 404,
      error: 'Not Found',
      message: 'Không tìm thấy khóa học.',
    }),
  )
  @ApiConflictResponse(
    errorResponse('Trùng vị trí, sai loại kỳ thi hoặc dữ liệu vừa thay đổi.', {
      statusCode: 409,
      error: 'Conflict',
      message: 'Vị trí bài học đã tồn tại trong khóa học này.',
    }),
  )
  create(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Body({ schema: createLessonSchema }) dto: CreateLessonDto,
  ) {
    return this.lessonsService.create(courseId, dto);
  }
}

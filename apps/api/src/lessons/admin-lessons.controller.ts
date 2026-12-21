import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiOkResponse,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import {
  badRequest,
  errorResponse,
  forbidden,
  unauthorized,
} from '../common/swagger/error-responses.js';
import {
  createLessonSchema,
  type CreateLessonDto,
} from './dto/create-lesson.dto.js';
import { adminLessonSummary, createdLesson } from './dto/lesson.responses.js';
import {
  reorderLessonsSchema,
  type ReorderLessonsDto,
} from './dto/reorder-lessons.dto.js';
import {
  updateLessonSchema,
  type UpdateLessonDto,
} from './dto/update-lesson.dto.js';
import { LessonsService } from './lessons.service.js';

@ApiTags('Admin - Lessons')
@ApiBearerAuth()
@ApiUnauthorizedResponse(unauthorized)
@ApiForbiddenResponse(forbidden)
@Roles(Role.ADMIN)
@Controller('admin/courses/:courseId/lessons')
export class AdminLessonsController {
  constructor(private readonly lessonsService: LessonsService) {}

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách bài học theo thứ tự trong khóa học' })
  @ApiParam({ name: 'courseId', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({
    description: 'Danh sách bài học dành cho quản trị viên.',
    standardSchema: adminLessonSummary.array(),
  })
  @ApiBadRequestResponse({ description: 'ID khóa học không hợp lệ.' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy khóa học.' })
  findAllForAdmin(@Param('courseId', ParseUUIDPipe) courseId: string) {
    return this.lessonsService.findAllForAdmin(courseId);
  }

  @Get(':lessonId')
  @ApiOperation({ summary: 'Lấy chi tiết bài học dành cho quản trị viên' })
  @ApiParam({ name: 'courseId', schema: { type: 'string', format: 'uuid' } })
  @ApiParam({ name: 'lessonId', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({
    description: 'Nội dung bài học kèm thời gian tạo và cập nhật.',
    standardSchema: createdLesson,
  })
  @ApiBadRequestResponse({
    description: 'ID khóa học hoặc bài học không hợp lệ.',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy bài học trong khóa học này.',
  })
  findOneForAdmin(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Param('lessonId', ParseUUIDPipe) lessonId: string,
  ) {
    return this.lessonsService.findOneForAdmin(courseId, lessonId);
  }

  @Patch('reorder')
  @ApiOperation({
    summary: 'Sắp xếp toàn bộ bài học trong khóa học',
    description:
      'Gửi mỗi ID đúng một lần. Vị trí được đánh lại từ 1 theo thứ tự trong lessonIds.',
  })
  @ApiParam({ name: 'courseId', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({
    description: 'Danh sách theo thứ tự mới.',
    standardSchema: adminLessonSummary.array(),
  })
  @ApiBadRequestResponse({
    description: 'ID không hợp lệ hoặc danh sách không khớp với khóa học.',
  })
  @ApiNotFoundResponse({ description: 'Không tìm thấy khóa học.' })
  @ApiConflictResponse({
    description: 'Dữ liệu vừa thay đổi. Hãy tải lại danh sách.',
  })
  reorder(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Body({ schema: reorderLessonsSchema }) dto: ReorderLessonsDto,
  ) {
    return this.lessonsService.reorder(courseId, dto.lessonIds);
  }

  @Patch(':lessonId')
  @ApiOperation({
    summary: 'Cập nhật nội dung bài học',
    description:
      'Bỏ qua trường để giữ nguyên. Gửi null để gỡ media hoặc đề luyện tập.',
  })
  @ApiParam({ name: 'courseId', schema: { type: 'string', format: 'uuid' } })
  @ApiParam({ name: 'lessonId', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({
    description: 'Bài học sau cập nhật.',
    standardSchema: createdLesson,
  })
  @ApiBadRequestResponse({
    description: 'ID hoặc dữ liệu cập nhật không hợp lệ.',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy khóa học, bài học, media hoặc đề luyện tập.',
  })
  @ApiConflictResponse({
    description: 'Media không hợp lệ, sai loại kỳ thi hoặc dữ liệu vừa thay đổi.',
  })
  update(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Param('lessonId', ParseUUIDPipe) lessonId: string,
    @Body({ schema: updateLessonSchema }) dto: UpdateLessonDto,
  ) {
    return this.lessonsService.update(courseId, lessonId, dto);
  }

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
    errorResponse('Media không hợp lệ, trùng vị trí, sai loại kỳ thi hoặc dữ liệu vừa thay đổi.', {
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

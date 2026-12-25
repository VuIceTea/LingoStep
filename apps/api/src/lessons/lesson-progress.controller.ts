import { noteSchema, type NoteDto } from './dto/lesson-note.dto.js';
import { Body, Controller, Get, Put, Param, ParseUUIDPipe } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags, ApiBearerAuth, ApiParam, ApiOperation, ApiOkResponse, ApiUnauthorizedResponse, ApiForbiddenResponse, ApiNotFoundResponse, ApiConflictResponse, ApiBadRequestResponse, } from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { forbidden, unauthorized } from '../common/dto/error-responses.js';
import { courseProgress, courseResume, lessonView } from './dto/course-progress.response.js';
import { LessonProgressService } from './lesson-progress.service.js';

@ApiTags('Lesson Progress')
@ApiBearerAuth()
@ApiUnauthorizedResponse(unauthorized)
@ApiForbiddenResponse(forbidden)
@ApiBadRequestResponse({
  description: 'ID khóa học hoặc bài học không hợp lệ.',
})
@ApiParam({ name: 'courseId', schema: { type: 'string', format: 'uuid' } })
@Roles(Role.STUDENT)
@Controller('courses/:courseId')
export class LessonProgressController {
  constructor(private readonly progress: LessonProgressService) { }
  @Get('room')
  @ApiOperation({ summary: 'Phòng học và ghi chú của học viên đã ghi danh' })
  room(@CurrentUser() user: CurrentAccount, @Param('courseId', ParseUUIDPipe) courseId: string) {
    return this.progress.room(user.id, courseId);
  }

  @Put('lessons/:lessonId/note')
  @ApiOperation({ summary: 'Lưu ghi chú riêng cho bài học' })
  note(@CurrentUser() user: CurrentAccount, @Param('courseId', ParseUUIDPipe) courseId: string,
    @Param('lessonId', ParseUUIDPipe) lessonId: string, @Body({ schema: noteSchema }) body: NoteDto) {
    return this.progress.saveNote(user.id, courseId, lessonId, body.note);
  }

  @Get('resume')
  @ApiOperation({
    summary: 'Tìm bài học để tiếp tục',
    description: 'Ưu tiên bài đang học gần nhất, sau đó đến bài chưa hoàn thành đầu tiên theo thứ tự. Trả về resume_lesson bằng null khi không còn bài.',
  })
  @ApiOkResponse({
    description: 'Lượt xem gần nhất và bài học được đề xuất.',
    standardSchema: courseResume,
  })
  resume(@CurrentUser() user: CurrentAccount, @Param('courseId', ParseUUIDPipe) courseId: string,) {
    return this.progress.resume(user.id, courseId);
  }

  @Put('lessons/:lessonId/view')
  @ApiParam({ name: 'lessonId', schema: { type: 'string', format: 'uuid' } })
  @ApiOperation({ summary: 'Ghi nhận khi học viên mở bài học' })
  @ApiOkResponse({
    description: 'Thời điểm xem do máy chủ ghi nhận.',
    standardSchema: lessonView,
  })
  @ApiNotFoundResponse({ description: 'Bài học không thuộc khóa học này.' })
  @ApiConflictResponse({ description: 'Tiến độ vừa thay đổi. Vui lòng thử lại.' })
  view(
    @CurrentUser() user: CurrentAccount,
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Param('lessonId', ParseUUIDPipe) lessonId: string,
  ) {
    return this.progress.view(user.id, courseId, lessonId);
  }

  @Get('progress')
  @ApiOperation({ summary: 'Xem tiến độ học của tài khoản hiện tại' })
  @ApiOkResponse({
    description: 'Tiến độ và trạng thái từng bài theo thứ tự học.',
    standardSchema: courseProgress,
  })
  getProgress(@CurrentUser() user: CurrentAccount, @Param('courseId', ParseUUIDPipe) courseId: string,) {
    return this.progress.getProgress(user.id, courseId);
  }

  @Put('lessons/:lessonId/complete')
  @ApiParam({ name: 'lessonId', schema: { type: 'string', format: 'uuid' } })
  @ApiOperation({
    summary: 'Đánh dấu hoàn thành bài học',
    description:
      'Gửi lại giữ nguyên thời điểm hoàn thành. Khóa có thi cuối kỳ cần được xét riêng sau khi thi.',
  })
  @ApiOkResponse({
    description: 'Tiến độ sau khi ghi nhận bài học.',
    standardSchema: courseProgress,
  })
  @ApiNotFoundResponse({ description: 'Bài học không thuộc khóa học này.' })
  @ApiConflictResponse({
    description: 'Tiến độ vừa thay đổi. Vui lòng thử lại.',
  })
  complete(
    @CurrentUser() user: CurrentAccount,
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Param('lessonId', ParseUUIDPipe) lessonId: string,
  ) {
    return this.progress.complete(user.id, courseId, lessonId.toLowerCase());
  }
}

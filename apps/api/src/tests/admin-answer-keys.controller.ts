import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Put,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { forbidden, unauthorized } from '../common/swagger/error-responses.js';
import {
  answerKeyResponse,
  setAnswerKeySchema,
  type SetAnswerKeyDto,
} from './dto/set-answer-key.dto.js';
import { AnswerKeysService } from './answer-keys.service.js';

@ApiTags('Admin - Answer Keys')
@ApiBearerAuth()
@ApiUnauthorizedResponse(unauthorized)
@ApiForbiddenResponse(forbidden)
@ApiParam({ name: 'testId', schema: { type: 'string', format: 'uuid' } })
@ApiParam({ name: 'versionId', schema: { type: 'string', format: 'uuid' } })
@ApiParam({ name: 'sectionId', schema: { type: 'string', format: 'uuid' } })
@ApiParam({ name: 'groupId', schema: { type: 'string', format: 'uuid' } })
@ApiParam({ name: 'questionId', schema: { type: 'string', format: 'uuid' } })
@Roles(Role.ADMIN)
@Controller(
  'admin/tests/:testId/versions/:versionId/sections/:sectionId/question-groups/:groupId/questions/:questionId/answer-key',
)
export class AdminAnswerKeysController {
  constructor(private readonly keys: AnswerKeysService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Xem đáp án và lời giải của câu hỏi' })
  @ApiOkResponse({
    description: 'Đáp án và lời giải Markdown.',
    standardSchema: answerKeyResponse,
  })
  @ApiBadRequestResponse({ description: 'ID trong đường dẫn không hợp lệ.' })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy đáp án của câu hỏi trong nhóm này.',
  })
  findOne(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Param('sectionId', ParseUUIDPipe) sectionId: string,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('questionId', ParseUUIDPipe) questionId: string,
  ) {
    return this.keys.findOne(testId, versionId, sectionId, groupId, questionId);
  }

  @Delete()
  @HttpCode(204)
  @ApiOperation({
    summary: 'Gỡ đáp án và lời giải trong bản nháp',
    description:
      'Giữ nguyên câu hỏi và các lựa chọn để quản trị viên có thể chỉnh sửa.',
  })
  @ApiNoContentResponse({ description: 'Đã gỡ đáp án và lời giải.' })
  @ApiBadRequestResponse({ description: 'ID trong đường dẫn không hợp lệ.' })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy phiên bản hoặc đáp án tương ứng.',
  })
  @ApiConflictResponse({
    description: 'Chỉ có thể gỡ đáp án trong bản nháp của đề chưa lưu trữ.',
  })
  remove(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Param('sectionId', ParseUUIDPipe) sectionId: string,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('questionId', ParseUUIDPipe) questionId: string,
  ) {
    return this.keys.remove(testId, versionId, sectionId, groupId, questionId);
  }

  @Put()
  @ApiOperation({
    summary: 'Tạo hoặc thay thế đáp án của câu hỏi trong bản nháp',
    description:
      'Trắc nghiệm dùng correctIndexes tính từ 0, câu điền từ dùng acceptedAnswers. Bỏ qua explanationMd hoặc gửi null sẽ xóa lời giải cũ.',
  })
  @ApiOkResponse({
    description: 'Đáp án và lời giải đã lưu.',
    standardSchema: answerKeyResponse,
  })
  @ApiBadRequestResponse({ description: 'ID hoặc đáp án không hợp lệ.' })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy phiên bản hoặc câu hỏi tương ứng.',
  })
  @ApiConflictResponse({
    description:
      'Phiên bản không thể chỉnh sửa hoặc câu hỏi không hỗ trợ thiết lập đáp án.',
  })
  set(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Param('sectionId', ParseUUIDPipe) sectionId: string,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @Body({ schema: setAnswerKeySchema }) dto: SetAnswerKeyDto,
  ) {
    return this.keys.set(
      testId,
      versionId,
      sectionId,
      groupId,
      questionId,
      dto,
    );
  }
}

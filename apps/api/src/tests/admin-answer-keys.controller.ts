import { Body, Controller, Param, ParseUUIDPipe, Put } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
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

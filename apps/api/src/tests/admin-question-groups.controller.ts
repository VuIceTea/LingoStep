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
import { forbidden, unauthorized } from '../common/swagger/error-responses.js';
import {
  createdQuestionGroup,
  createQuestionGroupSchema,
  type CreateQuestionGroupDto,
} from './dto/create-question-group.dto.js';
import { QuestionGroupsService } from './question-groups.service.js';

@ApiTags('Admin - Question Groups')
@ApiBearerAuth()
@ApiUnauthorizedResponse(unauthorized)
@ApiForbiddenResponse(forbidden)
@ApiParam({ name: 'testId', schema: { type: 'string', format: 'uuid' } })
@ApiParam({ name: 'versionId', schema: { type: 'string', format: 'uuid' } })
@ApiParam({ name: 'sectionId', schema: { type: 'string', format: 'uuid' } })
@Roles(Role.ADMIN)
@Controller(
  'admin/tests/:testId/versions/:versionId/sections/:sectionId/question-groups',
)
export class AdminQuestionGroupsController {
  constructor(private readonly groups: QuestionGroupsService) {}
  @Post()
  @ApiOperation({
    summary: 'Tạo nhóm câu hỏi trong phần thi',
    description:
      'Chỉ tạo trên bản nháp của đề chưa lưu trữ. Vị trí bắt đầu từ 1 và duy nhất trong mỗi phần thi. Có thể bổ sung nội dung sau.',
  })
  @ApiCreatedResponse({
    description: 'Đã tạo nhóm câu hỏi.',
    standardSchema: createdQuestionGroup,
  })
  @ApiBadRequestResponse({
    description: 'ID hoặc thông tin nhóm câu hỏi không hợp lệ.',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy phiên bản, phần thi hoặc tệp audio.',
  })
  @ApiConflictResponse({
    description:
      'Trùng vị trí, tệp không phải audio sẵn sàng hoặc phiên bản không thể chỉnh sửa.',
  })
  create(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Param('sectionId', ParseUUIDPipe) sectionId: string,
    @Body({ schema: createQuestionGroupSchema }) dto: CreateQuestionGroupDto,
  ) {
    return this.groups.create(testId, versionId, sectionId, dto);
  }
}

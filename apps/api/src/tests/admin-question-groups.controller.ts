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
import { forbidden, unauthorized } from '../common/swagger/error-responses.js';
import {
  createdQuestionGroup,
  createQuestionGroupSchema,
  type CreateQuestionGroupDto,
} from './dto/create-question-group.dto.js';
import {
  questionGroupList,
  questionGroupDetail,
} from './dto/question-group.responses.js';
import {
  updateQuestionGroupSchema,
  type UpdateQuestionGroupDto,
  reorderQuestionGroupsSchema,
  type ReorderQuestionGroupsDto,
} from './dto/update-question-group.dto.js';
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

  @Get()
  @ApiOperation({ summary: 'Liệt kê nhóm câu hỏi theo thứ tự trong phần thi' })
  @ApiOkResponse({
    description: 'Danh sách nhóm kèm số câu hỏi của từng nhóm.',
    standardSchema: questionGroupList,
  })
  @ApiBadRequestResponse({
    description: 'ID đề thi, phiên bản hoặc phần thi không hợp lệ.',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy phần thi trong phiên bản của đề thi này.',
  })
  findAllForAdmin(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Param('sectionId', ParseUUIDPipe) sectionId: string,
  ) {
    return this.groups.findAllForAdmin(testId, versionId, sectionId);
  }

  @Get(':groupId')
  @ApiParam({ name: 'groupId', schema: { type: 'string', format: 'uuid' } })
  @ApiOperation({ summary: 'Xem chi tiết nhóm câu hỏi' })
  @ApiOkResponse({
    description:
      'Nội dung Markdown, transcript, thông tin tệp audio và số câu hỏi.',
    standardSchema: questionGroupDetail,
  })
  @ApiBadRequestResponse({ description: 'ID trong đường dẫn không hợp lệ.' })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy nhóm câu hỏi trong phần thi này.',
  })
  findOneForAdmin(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Param('sectionId', ParseUUIDPipe) sectionId: string,
    @Param('groupId', ParseUUIDPipe) groupId: string,
  ) {
    return this.groups.findOneForAdmin(testId, versionId, sectionId, groupId);
  }

  @Patch('reorder')
  @ApiOperation({
    summary: 'Sắp xếp nhóm câu hỏi trong bản nháp',
    description:
      'Gửi mỗi ID trong phần thi đúng một lần. Vị trí được đánh lại từ 1 theo thứ tự trong groupIds.',
  })
  @ApiOkResponse({
    description: 'Danh sách nhóm theo thứ tự mới.',
    standardSchema: questionGroupList,
  })
  @ApiBadRequestResponse({
    description: 'ID không hợp lệ hoặc danh sách không khớp với phần thi.',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy phiên bản hoặc phần thi tương ứng.',
  })
  @ApiConflictResponse({
    description: 'Phiên bản không thể chỉnh sửa hoặc dữ liệu vừa thay đổi.',
  })
  reorder(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Param('sectionId', ParseUUIDPipe) sectionId: string,
    @Body({ schema: reorderQuestionGroupsSchema })
    dto: ReorderQuestionGroupsDto,
  ) {
    return this.groups.reorder(testId, versionId, sectionId, dto.groupIds);
  }

  @Patch(':groupId')
  @ApiParam({ name: 'groupId', schema: { type: 'string', format: 'uuid' } })
  @ApiOperation({
    summary: 'Cập nhật nhóm câu hỏi trong bản nháp',
    description:
      'Bỏ qua trường để giữ nguyên. Gửi null để gỡ nội dung hoặc liên kết audio.',
  })
  @ApiOkResponse({
    description: 'Chi tiết nhóm sau cập nhật.',
    standardSchema: questionGroupDetail,
  })
  @ApiBadRequestResponse({
    description: 'ID hoặc nội dung cập nhật không hợp lệ.',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy phiên bản, phần thi, nhóm câu hỏi hoặc audio.',
  })
  @ApiConflictResponse({
    description:
      'Phiên bản không thể chỉnh sửa hoặc tệp không phải audio sẵn sàng.',
  })
  update(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Param('sectionId', ParseUUIDPipe) sectionId: string,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body({ schema: updateQuestionGroupSchema }) dto: UpdateQuestionGroupDto,
  ) {
    return this.groups.update(testId, versionId, sectionId, groupId, dto);
  }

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

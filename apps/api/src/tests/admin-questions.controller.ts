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
  createdQuestion,
  createQuestionSchema,
  type CreateQuestionDto,
} from './dto/create-question.dto.js';
import { questionList, questionDetail } from './dto/question.responses.js';
import {
  updateQuestionSchema,
  type UpdateQuestionDto,
  reorderQuestionsSchema,
  type ReorderQuestionsDto,
} from './dto/update-question.dto.js';
import { QuestionsService } from './questions.service.js';

@ApiTags('Admin - Questions')
@ApiBearerAuth()
@ApiUnauthorizedResponse(unauthorized)
@ApiForbiddenResponse(forbidden)
@ApiParam({ name: 'testId', schema: { type: 'string', format: 'uuid' } })
@ApiParam({ name: 'versionId', schema: { type: 'string', format: 'uuid' } })
@ApiParam({ name: 'sectionId', schema: { type: 'string', format: 'uuid' } })
@ApiParam({ name: 'groupId', schema: { type: 'string', format: 'uuid' } })
@Roles(Role.ADMIN)
@Controller(
  'admin/tests/:testId/versions/:versionId/sections/:sectionId/question-groups/:groupId/questions',
)
export class AdminQuestionsController {
  constructor(private readonly questions: QuestionsService) {}

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách câu hỏi trong nhóm theo thứ tự' })
  @ApiOkResponse({
    description: 'Câu hỏi, lựa chọn, điểm và trạng thái thiết lập đáp án.',
    standardSchema: questionList,
  })
  @ApiBadRequestResponse({ description: 'ID trong đường dẫn không hợp lệ.' })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy nhóm câu hỏi trong phần thi này.',
  })
  findAllForAdmin(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Param('sectionId', ParseUUIDPipe) sectionId: string,
    @Param('groupId', ParseUUIDPipe) groupId: string,
  ) {
    return this.questions.findAllForAdmin(
      testId,
      versionId,
      sectionId,
      groupId,
    );
  }

  @Get(':questionId')
  @ApiParam({ name: 'questionId', schema: { type: 'string', format: 'uuid' } })
  @ApiOperation({ summary: 'Xem chi tiết câu hỏi trong nhóm' })
  @ApiOkResponse({
    description: 'Thông tin câu hỏi, hình ảnh và trạng thái thiết lập đáp án.',
    standardSchema: questionDetail,
  })
  @ApiBadRequestResponse({ description: 'ID trong đường dẫn không hợp lệ.' })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy câu hỏi trong nhóm này.',
  })
  findOneForAdmin(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Param('sectionId', ParseUUIDPipe) sectionId: string,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('questionId', ParseUUIDPipe) questionId: string,
  ) {
    return this.questions.findOneForAdmin(
      testId,
      versionId,
      sectionId,
      groupId,
      questionId,
    );
  }

  @Patch('reorder')
  @ApiOperation({
    summary: 'Sắp xếp câu hỏi trong nhóm',
    description: 'Gửi đủ mỗi ID một lần. Vị trí mới bắt đầu từ 1.',
  })
  @ApiOkResponse({
    description: 'Danh sách câu hỏi theo thứ tự mới.',
    standardSchema: questionList,
  })
  @ApiBadRequestResponse({
    description: 'ID hoặc danh sách câu hỏi không hợp lệ.',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy phiên bản hoặc nhóm tương ứng.',
  })
  @ApiConflictResponse({
    description: 'Không thể chỉnh sửa phiên bản hoặc dữ liệu vừa thay đổi.',
  })
  reorder(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Param('sectionId', ParseUUIDPipe) sectionId: string,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body({ schema: reorderQuestionsSchema }) dto: ReorderQuestionsDto,
  ) {
    return this.questions.reorder(
      testId,
      versionId,
      sectionId,
      groupId,
      dto.questionIds,
    );
  }

  @Patch(':questionId')
  @ApiParam({ name: 'questionId', schema: { type: 'string', format: 'uuid' } })
  @ApiOperation({
    summary: 'Cập nhật câu hỏi trong bản nháp',
    description:
      'Gửi imageId bằng null để gỡ ảnh. Chỉ đổi lựa chọn cho câu trắc nghiệm chưa có đáp án.',
  })
  @ApiOkResponse({
    description: 'Chi tiết câu hỏi sau cập nhật.',
    standardSchema: questionDetail,
  })
  @ApiBadRequestResponse({
    description: 'ID hoặc thông tin câu hỏi không hợp lệ.',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy phiên bản, câu hỏi hoặc hình ảnh.',
  })
  @ApiConflictResponse({
    description:
      'Phiên bản không thể chỉnh sửa, ảnh chưa sẵn sàng hoặc lựa chọn bị khóa do đã có đáp án.',
  })
  update(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Param('sectionId', ParseUUIDPipe) sectionId: string,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @Body({ schema: updateQuestionSchema }) dto: UpdateQuestionDto,
  ) {
    return this.questions.update(
      testId,
      versionId,
      sectionId,
      groupId,
      questionId,
      dto,
    );
  }

  @Post()
  @ApiOperation({
    summary: 'Tạo câu hỏi trong nhóm',
    description:
      'Chỉ tạo trên bản nháp của đề chưa lưu trữ. Câu tự luận cần phần thi chấm thủ công. Vị trí được đánh từ 1 trong từng nhóm. Đáp án đúng được lưu riêng.',
  })
  @ApiCreatedResponse({
    description: 'Đã tạo câu hỏi.',
    standardSchema: createdQuestion,
  })
  @ApiBadRequestResponse({
    description: 'ID hoặc dữ liệu câu hỏi không hợp lệ.',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy phiên bản, nhóm câu hỏi hoặc hình ảnh.',
  })
  @ApiConflictResponse({
    description:
      'Trùng vị trí, sai chế độ chấm, ảnh chưa sẵn sàng hoặc phiên bản không thể chỉnh sửa.',
  })
  create(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Param('sectionId', ParseUUIDPipe) sectionId: string,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body({ schema: createQuestionSchema }) dto: CreateQuestionDto,
  ) {
    return this.questions.create(testId, versionId, sectionId, groupId, dto);
  }
}

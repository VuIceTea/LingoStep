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
  createdTestSection,
  createTestSectionSchema,
  type CreateTestSectionDto,
} from './dto/create-test-section.dto.js';
import {
  testSectionList,
  testSectionDetail,
} from './dto/test-section.responses.js';
import {
  updateTestSectionSchema,
  type UpdateTestSectionDto,
  reorderTestSectionsSchema,
  type ReorderTestSectionsDto,
} from './dto/update-test-section.dto.js';
import { TestSectionsService } from './test-sections.service.js';

@ApiTags('Admin - Test Sections')
@ApiBearerAuth()
@ApiUnauthorizedResponse(unauthorized)
@ApiForbiddenResponse(forbidden)
@ApiParam({ name: 'testId', schema: { type: 'string', format: 'uuid' } })
@ApiParam({ name: 'versionId', schema: { type: 'string', format: 'uuid' } })
@Roles(Role.ADMIN)
@Controller('admin/tests/:testId/versions/:versionId/sections')
export class AdminTestSectionsController {
  constructor(private readonly sections: TestSectionsService) {}

  @Get()
  @ApiOperation({ summary: 'Liệt kê phần thi theo thứ tự trong phiên bản' })
  @ApiOkResponse({
    description: 'Danh sách phần thi và số nhóm câu hỏi của từng phần.',
    standardSchema: testSectionList,
  })
  @ApiBadRequestResponse({
    description: 'ID đề thi hoặc phiên bản không hợp lệ.',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy phiên bản thuộc đề thi này.',
  })
  findAllForAdmin(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
  ) {
    return this.sections.findAllForAdmin(testId, versionId);
  }

  @Get(':sectionId')
  @ApiParam({ name: 'sectionId', schema: { type: 'string', format: 'uuid' } })
  @ApiOperation({ summary: 'Xem chi tiết phần thi' })
  @ApiOkResponse({
    description: 'Thông tin phần thi, tiêu chí chấm điểm và số nhóm câu hỏi.',
    standardSchema: testSectionDetail,
  })
  @ApiBadRequestResponse({
    description: 'ID đề thi, phiên bản hoặc phần thi không hợp lệ.',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy phần thi trong phiên bản của đề thi này.',
  })
  findOneForAdmin(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Param('sectionId', ParseUUIDPipe) sectionId: string,
  ) {
    return this.sections.findOneForAdmin(testId, versionId, sectionId);
  }

  @Patch('reorder')
  @ApiOperation({
    summary: 'Sắp xếp phần thi trong bản nháp',
    description:
      'Gửi mỗi ID đúng một lần. Vị trí được đánh lại từ 1 theo thứ tự trong sectionIds.',
  })
  @ApiOkResponse({
    description: 'Danh sách theo thứ tự mới.',
    standardSchema: testSectionList,
  })
  @ApiBadRequestResponse({
    description: 'ID không hợp lệ hoặc danh sách không khớp với phiên bản.',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy phiên bản thuộc đề thi này.',
  })
  @ApiConflictResponse({
    description: 'Phiên bản không thể chỉnh sửa hoặc dữ liệu vừa thay đổi.',
  })
  reorder(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Body({ schema: reorderTestSectionsSchema }) dto: ReorderTestSectionsDto,
  ) {
    return this.sections.reorder(testId, versionId, dto.sectionIds);
  }

  @Patch(':sectionId')
  @ApiParam({ name: 'sectionId', schema: { type: 'string', format: 'uuid' } })
  @ApiOperation({
    summary: 'Cập nhật phần thi trong bản nháp',
    description:
      'Bỏ qua trường để giữ nguyên. Gửi suggestedSeconds bằng null để gỡ thời gian đề xuất.',
  })
  @ApiOkResponse({
    description: 'Chi tiết phần thi sau cập nhật.',
    standardSchema: testSectionDetail,
  })
  @ApiBadRequestResponse({
    description: 'ID hoặc thông tin phần thi không hợp lệ.',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy phiên bản hoặc phần thi tương ứng.',
  })
  @ApiConflictResponse({
    description:
      'Trùng mã, phiên bản không thể chỉnh sửa hoặc dữ liệu vừa thay đổi.',
  })
  update(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Param('sectionId', ParseUUIDPipe) sectionId: string,
    @Body({ schema: updateTestSectionSchema }) dto: UpdateTestSectionDto,
  ) {
    return this.sections.update(testId, versionId, sectionId, dto);
  }

  @Post()
  @ApiOperation({
    summary: 'Tạo phần thi trong phiên bản nháp',
    description:
      'Mã được chuyển thành chữ hoa. Mã và vị trí phải duy nhất trong phiên bản. Chọn auto để chấm tự động hoặc manual để chấm thủ công.',
  })
  @ApiCreatedResponse({
    description: 'Đã tạo phần thi.',
    standardSchema: createdTestSection,
  })
  @ApiBadRequestResponse({
    description: 'ID hoặc thông tin phần thi không hợp lệ.',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy phiên bản thuộc đề thi này.',
  })
  @ApiConflictResponse({
    description:
      'Trùng mã hoặc vị trí, đề đã lưu trữ, phiên bản không còn là bản nháp hoặc dữ liệu vừa thay đổi.',
  })
  create(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Body({ schema: createTestSectionSchema }) dto: CreateTestSectionDto,
  ) {
    return this.sections.create(testId, versionId, dto);
  }
}

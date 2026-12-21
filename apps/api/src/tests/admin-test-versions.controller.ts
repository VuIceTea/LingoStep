import {
  Body,
  Controller,
  Get,
  Query,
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
  createdTestVersion,
  createTestVersionSchema,
  type CreateTestVersionDto,
} from './dto/create-test-version.dto.js';
import {
  queryTestVersionSchema,
  type QueryTestVersionDto,
} from './dto/query-test-version.dto.js';
import {
  testVersionPage,
  testVersionDetail,
} from './dto/test-version.responses.js';
import {
  updateTestVersionSchema,
  type UpdateTestVersionDto,
} from './dto/update-test-version.dto.js';
import { publishCheckResponse } from './dto/publish-check.response.js';
import { TestVersionsService } from './test-versions.service.js';

@ApiTags('Admin - Test Versions')
@ApiBearerAuth()
@ApiUnauthorizedResponse(unauthorized)
@ApiForbiddenResponse(forbidden)
@ApiParam({ name: 'testId', schema: { type: 'string', format: 'uuid' } })
@Roles(Role.ADMIN)
@Controller('admin/tests/:testId/versions')
export class AdminTestVersionsController {
  constructor(private readonly versions: TestVersionsService) {}

  @Get()
  @ApiOperation({
    summary: 'Liệt kê phiên bản của đề thi',
    description:
      'Xếp theo số phiên bản giảm dần, bao gồm cả lịch sử của đề đã lưu trữ.',
  })
  @ApiOkResponse({
    description: 'Danh sách phiên bản kèm số phần thi và thông tin phân trang.',
    standardSchema: testVersionPage,
  })
  @ApiBadRequestResponse({
    description: 'ID đề thi hoặc tham số truy vấn không hợp lệ.',
  })
  @ApiNotFoundResponse({ description: 'Không tìm thấy đề thi.' })
  findAllForAdmin(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Query({ schema: queryTestVersionSchema }) query: QueryTestVersionDto,
  ) {
    return this.versions.findAllForAdmin(testId, query);
  }

  @Patch(':versionId/publish')
  @ApiParam({ name: 'versionId', schema: { type: 'string', format: 'uuid' } })
  @ApiOperation({
    summary: 'Xuất bản phiên bản đề thi',
    description:
      'Kiểm tra lại bản nháp và lưu trữ phiên bản đang xuất bản của cùng đề. Nếu chưa đạt điều kiện, xem danh sách issues trong phản hồi 409.',
  })
  @ApiOkResponse({
    description: 'Phiên bản vừa xuất bản.',
    standardSchema: testVersionDetail,
  })
  @ApiBadRequestResponse({
    description: 'ID đề thi hoặc phiên bản không hợp lệ.',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy phiên bản thuộc đề thi này.',
  })
  @ApiConflictResponse({
    description: 'Chưa đủ điều kiện xuất bản hoặc dữ liệu vừa thay đổi.',
  })
  publish(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
  ) {
    return this.versions.publish(testId, versionId);
  }

  @Get(':versionId/publish-check')
  @ApiParam({ name: 'versionId', schema: { type: 'string', format: 'uuid' } })
  @ApiOperation({
    summary: 'Kiểm tra điều kiện xuất bản',
    description:
      'Chỉ đọc dữ liệu. Nếu can_publish là false, xem issues để xác định vị trí cần sửa.',
  })
  @ApiOkResponse({
    description: 'Kết quả kiểm tra và danh sách lỗi.',
    standardSchema: publishCheckResponse,
  })
  @ApiBadRequestResponse({ description: 'ID không hợp lệ.' })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy phiên bản thuộc đề thi này.',
  })
  checkPublication(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
  ) {
    return this.versions.checkPublication(testId, versionId);
  }

  @Get(':versionId')
  @ApiOperation({ summary: 'Xem chi tiết phiên bản của đề thi' })
  @ApiParam({ name: 'versionId', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({
    description: 'Phiên bản kèm cấu hình chấm điểm và số phần thi.',
    standardSchema: testVersionDetail,
  })
  @ApiBadRequestResponse({
    description: 'ID đề thi hoặc phiên bản không hợp lệ.',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy phiên bản thuộc đề thi này.',
  })
  findOneForAdmin(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
  ) {
    return this.versions.findOneForAdmin(testId, versionId);
  }

  @Patch(':versionId')
  @ApiOperation({
    summary: 'Cập nhật phiên bản nháp',
    description:
      'Chỉ sửa tên phiên bản và thời gian làm bài của bản nháp thuộc đề chưa lưu trữ. Trường bỏ qua được giữ nguyên.',
  })
  @ApiParam({ name: 'versionId', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({
    description: 'Chi tiết phiên bản sau khi cập nhật.',
    standardSchema: testVersionDetail,
  })
  @ApiBadRequestResponse({
    description: 'ID hoặc nội dung cập nhật không hợp lệ.',
  })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy phiên bản thuộc đề thi này.',
  })
  @ApiConflictResponse({
    description: 'Phiên bản không còn là bản nháp hoặc đề thi đã lưu trữ.',
  })
  update(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Body({ schema: updateTestVersionSchema }) dto: UpdateTestVersionDto,
  ) {
    return this.versions.update(testId, versionId, dto);
  }

  @Post()
  @ApiOperation({
    summary: 'Tạo phiên bản nháp của đề thi',
    description:
      'Đánh số từ 1 theo từng đề và lưu tên đề hiện tại. Bản nháp mới chưa có câu hỏi hoặc cấu hình chấm điểm.',
  })
  @ApiCreatedResponse({
    description: 'Đã tạo bản nháp.',
    standardSchema: createdTestVersion,
  })
  @ApiBadRequestResponse({
    description: 'ID đề thi hoặc thời gian làm bài không hợp lệ.',
  })
  @ApiNotFoundResponse({ description: 'Không tìm thấy đề thi.' })
  @ApiConflictResponse({
    description: 'Đề đã lưu trữ, hết số phiên bản hoặc dữ liệu vừa thay đổi.',
  })
  create(
    @Param('testId', ParseUUIDPipe) testId: string,
    @Body({ schema: createTestVersionSchema }) dto: CreateTestVersionDto,
  ) {
    return this.versions.create(testId, dto);
  }
}

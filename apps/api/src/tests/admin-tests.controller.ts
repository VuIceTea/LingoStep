import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  ApiTags,
  ApiOkResponse,
  ApiParam,
  ApiBearerAuth,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
  ApiOperation,
  ApiCreatedResponse,
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiConflictResponse,
} from '@nestjs/swagger';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { unauthorized, forbidden } from '../common/dto/error-responses.js';
import { createTestSchema, type CreateTestDto } from './dto/create-test.dto.js';
import {
  queryAdminTestSchema,
  type QueryAdminTestDto,
} from './dto/query-admin-test.dto.js';
import {
  adminTest,
  adminTestPage,
  adminTestDetail,
} from './dto/test.responses.js';
import { updateTestSchema, type UpdateTestDto } from './dto/update-test.dto.js';
import { structureSchema, type StructureDto } from './dto/structure.dto.js';
import { TestsService } from './tests.service.js';

@ApiTags('Admin - Tests')
@ApiBearerAuth()
@ApiUnauthorizedResponse(unauthorized)
@ApiForbiddenResponse(forbidden)
@Roles(Role.ADMIN)
@Controller('admin/tests')
export class AdminTestsController {
  constructor(private readonly tests: TestsService) {}

  @Get(':id/structure')
  @ApiOperation({ summary: 'Đọc cấu trúc phiên bản đề thi' })
  structure(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('versionId', new ParseUUIDPipe({ optional: true }))
    versionId?: string,
  ) {
    return this.tests.structure(id, versionId);
  }
  @Patch(':id/structure')
  @ApiOperation({ summary: 'Lưu cấu trúc bản nháp trắc nghiệm đơn' })
  saveStructure(
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: structureSchema }) body: StructureDto,
  ) {
    return this.tests.saveStructure(id, body);
  }
  @Get()
  @ApiOperation({
    summary: 'Lấy danh sách đề thi dành cho quản trị viên',
    description:
      'Sắp xếp theo ngày tạo mới nhất. Hỗ trợ tìm theo tên, lọc loại kỳ thi và trạng thái lưu trữ.',
  })
  @ApiOkResponse({
    description: 'Danh sách đề thi và thông tin phân trang.',
    standardSchema: adminTestPage,
  })
  @ApiBadRequestResponse({ description: 'Tham số truy vấn không hợp lệ.' })
  findAllForAdmin(
    @Query({ schema: queryAdminTestSchema }) query: QueryAdminTestDto,
  ) {
    return this.tests.findAllForAdmin(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Xem chi tiết đề thi và số phiên bản' })
  @ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({
    description: 'Thông tin đề thi, loại kỳ thi, người tạo và số phiên bản.',
    standardSchema: adminTestDetail,
  })
  @ApiBadRequestResponse({ description: 'ID đề thi không hợp lệ.' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy đề thi.' })
  findOneForAdmin(@Param('id', ParseUUIDPipe) id: string) {
    return this.tests.findOneForAdmin(id);
  }

  @Post()
  @ApiOperation({
    summary: 'Tạo đề thi',
    description:
      'Tạo thông tin đề thi cho loại kỳ thi đang hoạt động. Slug phải duy nhất trong từng loại kỳ thi. Nội dung và phiên bản được tạo riêng.',
  })
  @ApiCreatedResponse({
    description: 'Đã tạo đề thi.',
    standardSchema: adminTest,
  })
  @ApiBadRequestResponse({ description: 'Thông tin đề thi không hợp lệ.' })
  @ApiNotFoundResponse({
    description: 'Không tìm thấy loại kỳ thi đang hoạt động.',
  })
  @ApiConflictResponse({
    description:
      'Slug đã tồn tại trong loại kỳ thi này hoặc dữ liệu vừa thay đổi.',
  })
  create(
    @Body({ schema: createTestSchema }) dto: CreateTestDto,
    @CurrentUser() user: CurrentAccount,
  ) {
    return this.tests.create(dto, user.id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Cập nhật tên hoặc slug của đề chưa lưu trữ' })
  @ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({
    description: 'Đã cập nhật đề thi.',
    standardSchema: adminTest,
  })
  @ApiBadRequestResponse({
    description: 'ID hoặc dữ liệu cập nhật không hợp lệ.',
  })
  @ApiNotFoundResponse({ description: 'Không tìm thấy đề thi.' })
  @ApiConflictResponse({
    description: 'Đề đã lưu trữ hoặc slug bị trùng trong cùng loại kỳ thi.',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateTestSchema }) dto: UpdateTestDto,
  ) {
    return this.tests.update(id, dto);
  }

  @Patch(':id/archive')
  @ApiOperation({
    summary: 'Lưu trữ đề thi',
    description:
      'Giữ các phiên bản và lịch sử làm bài. Đề đang dùng trong khóa đã xuất bản không thể lưu trữ.',
  })
  @ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({
    description: 'Đã lưu trữ đề thi.',
    standardSchema: adminTest,
  })
  @ApiBadRequestResponse({ description: 'ID đề thi không hợp lệ.' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy đề thi.' })
  @ApiConflictResponse({
    description: 'Đề đã lưu trữ hoặc đang dùng trong khóa đã xuất bản.',
  })
  archive(@Param('id', ParseUUIDPipe) id: string) {
    return this.tests.archive(id);
  }

  @Patch(':id/restore')
  @ApiOperation({ summary: 'Khôi phục đề thi đã lưu trữ' })
  @ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({
    description: 'Đã khôi phục đề thi.',
    standardSchema: adminTest,
  })
  @ApiBadRequestResponse({ description: 'ID đề thi không hợp lệ.' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy đề thi.' })
  @ApiConflictResponse({ description: 'Đề chưa lưu trữ.' })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.tests.restore(id);
  }
}

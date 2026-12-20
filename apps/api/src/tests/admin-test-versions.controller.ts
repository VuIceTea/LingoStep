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
  createdTestVersion,
  createTestVersionSchema,
  type CreateTestVersionDto,
} from './dto/create-test-version.dto.js';
import { TestVersionsService } from './test-versions.service.js';

@ApiTags('Admin - Test Versions')
@ApiBearerAuth()
@ApiUnauthorizedResponse(unauthorized)
@ApiForbiddenResponse(forbidden)
@Roles(Role.ADMIN)
@Controller('admin/tests/:testId/versions')
export class AdminTestVersionsController {
  constructor(private readonly versions: TestVersionsService) {}
  @Post()
  @ApiOperation({
    summary: 'Tạo phiên bản nháp của đề thi',
    description:
      'Đánh số từ 1 theo từng đề và lưu tên đề hiện tại. Bản nháp mới chưa có câu hỏi hoặc cấu hình chấm điểm.',
  })
  @ApiParam({ name: 'testId', schema: { type: 'string', format: 'uuid' } })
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

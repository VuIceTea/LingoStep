import { Body, Controller, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  ApiTags,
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
import { unauthorized, forbidden } from '../common/swagger/error-responses.js';
import { createTestSchema, type CreateTestDto } from './dto/create-test.dto.js';
import { adminTest } from './dto/test.responses.js';
import { TestsService } from './tests.service.js';

@ApiTags('Admin - Tests')
@ApiBearerAuth()
@ApiUnauthorizedResponse(unauthorized)
@ApiForbiddenResponse(forbidden)
@Roles(Role.ADMIN)
@Controller('admin/tests')
export class AdminTestsController {
  constructor(private readonly tests: TestsService) {}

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
}

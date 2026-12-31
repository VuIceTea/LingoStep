import {
  Controller,
  Param,
  ParseUUIDPipe,
  Get,
  Post,
  Body,
  Header,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { AdminEnrollmentsService } from './admin-enrollments.service.js';
import {
  enrollmentAction,
  type EnrollmentAction,
} from './dto/admin-enrollments.dto.js';
@ApiBearerAuth()
@ApiTags('Admin - AdminEnrollments')
@Roles(Role.ADMIN)
@Controller('admin/enrollments')
export class AdminEnrollmentsController {
  constructor(private enrollments: AdminEnrollmentsService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Danh sách ghi danh và tiến độ' })
  list() {
    return this.enrollments.list();
  }
  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.enrollments.detail(id);
  }
  @Post()
  @ApiOperation({ summary: 'Ghi danh hoặc hủy ghi danh' })
  save(
    @CurrentUser() user: CurrentAccount,
    @Body({ schema: enrollmentAction }) body: EnrollmentAction,
  ) {
    return this.enrollments.save(user, body);
  }
}

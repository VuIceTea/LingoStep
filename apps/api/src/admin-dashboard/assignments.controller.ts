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
import { AssignmentsService } from './assignments.service.js';
import {
  assignmentSchema,
  type AssignmentInput,
} from './dto/assignments.dto.js';
@ApiBearerAuth()
@ApiTags('Admin - Assignments')
@Roles(Role.ADMIN)
@Controller('admin/assignments')
export class AssignmentsController {
  constructor(private assignments: AssignmentsService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Danh sách phân công' })
  list() {
    return this.assignments.list();
  }
  @Roles(Role.TEACHER)
  @Get(':courseId/progress')
  @Header('Cache-Control', 'private, no-store')
  progress(
    @Param('courseId', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentAccount,
  ) {
    return this.assignments.progress(id, user.id);
  }
  @Post()
  @ApiOperation({ summary: 'Cập nhật phân công' })
  save(
    @CurrentUser() user: CurrentAccount,
    @Body({ schema: assignmentSchema }) body: AssignmentInput,
  ) {
    return this.assignments.save(user, body);
  }
}

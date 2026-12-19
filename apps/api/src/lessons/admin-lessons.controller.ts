import { Controller } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { LessonsService } from './lessons.service.js';

@ApiTags('Admin - Lessons')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('admin/courses/:courseId/lessons')
export class AdminLessonsController {
  constructor(private readonly lessonsService: LessonsService) {}
}

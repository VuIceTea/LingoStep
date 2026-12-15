import { Controller, Get } from '@nestjs/common';
import { ExamTypesService } from './exam-types.service.js';
import { Public } from '@nestjs/authentication';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';

@Controller('exam-types')
export class ExamTypesController {
  constructor(private readonly examTypesService: ExamTypesService) { }

  @Public()
  @Get()
  findAll() {
    return this.examTypesService.findAll();
  }
  @Roles(Role.ADMIN)
  @Get('admin-test')
  adminTest() {
    return {
      message: 'Bạn có quyền truy cập API của Admin.',
    };
  }
}

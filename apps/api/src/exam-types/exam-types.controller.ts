import { Controller, Get } from '@nestjs/common';
import { ExamTypesService } from './exam-types.service.js';

@Controller('exam-types')
export class ExamTypesController {
  constructor(private readonly examTypesService: ExamTypesService) { }

  @Get()
  findAll() {
    return this.examTypesService.findAll();
  }
}

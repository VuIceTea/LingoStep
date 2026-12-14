import { Controller, Get } from '@nestjs/common';
import { ExamTypesService } from './exam-types.service.js';
import { Public } from '@nestjs/authentication';

@Controller('exam-types')
export class ExamTypesController {
  constructor(private readonly examTypesService: ExamTypesService) { }

  @Public()
  @Get()
  findAll() {
    return this.examTypesService.findAll();
  }
}

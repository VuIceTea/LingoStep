import { Controller, Get } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { ExamTypesService } from './exam-types.service.js';

@Controller('exam-types')
export class ExamTypesController {
  constructor(private readonly examTypesService: ExamTypesService) {}

  @Public()
  @Get()
  findAll() {
    return this.examTypesService.findAll();
  }
}

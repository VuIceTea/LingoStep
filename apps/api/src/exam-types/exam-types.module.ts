import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { ExamTypesService } from './exam-types.service.js';
import { ExamTypesController } from './exam-types.controller.js';

@Module({
  imports: [PrismaModule],
  controllers: [ExamTypesController],
  providers: [ExamTypesService],
})
export class ExamTypesModule {}

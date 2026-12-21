import {PrismaModule} from '../prisma/prisma.module.js';import {GradingRunner} from './grading-runner.service.js';
import { Module } from '@nestjs/common';
import { GradingService } from './grading.service.js';
@Module({ imports:[PrismaModule],providers: [GradingService,GradingRunner], exports: [GradingService,GradingRunner] })
export class GradingModule {}

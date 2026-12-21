import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TestAttemptsController } from './test-attempts.controller.js';
import { TestAttemptsService } from './test-attempts.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [TestAttemptsController],
  providers: [TestAttemptsService],
})
export class TestAttemptsModule {}

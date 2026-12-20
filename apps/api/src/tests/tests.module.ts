import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AdminTestsController } from './admin-tests.controller.js';
import { TestsService } from './tests.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [AdminTestsController],
  providers: [TestsService],
})
export class TestsModule {}

import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AdminTestSectionsController } from './admin-test-sections.controller.js';
import { TestSectionsService } from './test-sections.service.js';
import { AdminTestVersionsController } from './admin-test-versions.controller.js';
import { TestVersionsService } from './test-versions.service.js';
import { AdminTestsController } from './admin-tests.controller.js';
import { TestsService } from './tests.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [
    AdminTestsController,
    AdminTestVersionsController,
    AdminTestSectionsController,
  ],
  providers: [TestsService, TestVersionsService, TestSectionsService],
})
export class TestsModule {}

import { BankSampleService } from './bank-sample.service.js';
import { BankExcelService } from './bank-excel.service.js';
import { AdminBankToolsController } from './admin-bank-tools.controller.js';
import { BankService } from './bank.service.js';
import { AdminBankController } from './admin-bank.controller.js';
import { AdminExcelController } from './admin-excel.controller.js';
import { ExcelImportService } from './excel-import.service.js';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AdminAnswerKeysController } from './admin-answer-keys.controller.js';
import { AnswerKeysService } from './answer-keys.service.js';
import { AdminQuestionsController } from './admin-questions.controller.js';
import { QuestionsService } from './questions.service.js';
import { AdminQuestionGroupsController } from './admin-question-groups.controller.js';
import { QuestionGroupsService } from './question-groups.service.js';
import { AdminTestSectionsController } from './admin-test-sections.controller.js';
import { TestSectionsService } from './test-sections.service.js';
import { AdminTestVersionsController } from './admin-test-versions.controller.js';
import { TestVersionsService } from './test-versions.service.js';
import { AdminTestsController } from './admin-tests.controller.js';
import { TestsController } from './tests.controller.js';
import { TestLibraryService } from './test-library.service.js';
import { TestsService } from './tests.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [
    AdminBankToolsController,
    AdminBankController,
    AdminExcelController,
    TestsController,
    AdminTestsController,
    AdminTestVersionsController,
    AdminTestSectionsController,
    AdminQuestionGroupsController,
    AdminQuestionsController,
    AdminAnswerKeysController,
  ],
  providers: [
    BankExcelService,
    BankSampleService,
    BankService,
    ExcelImportService,
    TestLibraryService,
    TestsService,
    TestVersionsService,
    TestSectionsService,
    QuestionGroupsService,
    QuestionsService,
    AnswerKeysService,
  ],
})
export class TestsModule {}

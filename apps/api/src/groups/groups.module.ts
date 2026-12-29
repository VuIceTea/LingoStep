import { StudyRemindersService } from './study-reminders.service.js';
import { LessonsModule } from '../lessons/lessons.module.js';
import { GroupFilesController } from './group-files.controller.js';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { GroupsService } from './groups.service.js';
import { GroupsController } from './groups.controller.js';
@Module({
  imports: [PrismaModule, LessonsModule],
  controllers: [GroupsController, GroupFilesController],
  providers: [GroupsService, StudyRemindersService],
})
export class GroupsModule {}

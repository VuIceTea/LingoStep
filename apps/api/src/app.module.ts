import { AdminUsersModule } from './admin-users/admin-users.module.js';
import { AdminDashboardModule } from './admin-dashboard/admin-dashboard.module.js';
import {DictionaryModule} from './dictionary/dictionary.module.js';
import { CredentialsModule } from './credentials/credentials.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { FlashcardsModule } from './flashcards/flashcards.module.js';
import { GradingModule } from './grading/grading.module.js';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ExamTypesModule } from './exam-types/exam-types.module.js';
import { AuthModule } from './auth/auth.module.js';
import {
  AuthenticationGuard,
  AuthenticationModule,
} from '@nestjs/authentication';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { requireJwtSecret } from './config/http-security.config.js';
import { RolesGuard } from './common/guards/roles.guard.js';
import { EnrollmentsModule } from './enrollments/enrollments.module.js';
import { CoursesModule } from './courses/courses.module.js';
import { GroupsModule } from './groups/groups.module.js';
import { LessonsModule } from './lessons/lessons.module.js';
import { MediaModule } from './media/media.module.js';
import { TestAttemptsModule } from './test-attempts/test-attempts.module.js';
import { TestsModule } from './tests/tests.module.js';

@Module({
  imports: [
    AuthenticationModule.forRootAsync({
      globalGuard: false,
      useFactory: () => {
        const key = requireJwtSecret(process.env.JWT_SECRET, process.env.NODE_ENV === 'production');
        return {
          accessToken: { key, ttl: '15m' },
          refreshToken: {
            ttl: '7d',
            absoluteTtl: '30d',
          },
        };
      },
    }),
    ThrottlerModule.forRoot([{
      ttl: 60000, limit: 120,
      skipIf: () => process.env.NODE_ENV === 'test' || !!process.env.VITEST,
    }]),
    PrismaModule,
    ExamTypesModule,
    AuthModule,
    CoursesModule,
    EnrollmentsModule,
    AdminUsersModule,
    AdminDashboardModule,
    GroupsModule,
    LessonsModule,
    TestsModule,
    TestAttemptsModule,
    GradingModule,
    FlashcardsModule,
    DictionaryModule,
    NotificationsModule,
    CredentialsModule,
    MediaModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    {
      provide: APP_GUARD,
      useExisting: AuthenticationGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}

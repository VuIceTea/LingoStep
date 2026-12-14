import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ExamTypesModule } from './exam-types/exam-types.module.js';
import { AuthModule } from './auth/auth.module.js';
import { AuthenticationModule } from '@nestjs/authentication';

@Module({
  imports: [
    AuthenticationModule.forRootAsync({
      useFactory: () => {
        const key = process.env.JWT_SECRET;
        if (!key) {
          throw new Error('JWT is required');
        }
        return {
          accessToken: { key, ttl: '15m' },
          refreshToken: {
            ttl: '7d',
            absoluteTtl: '30d',
          }
        }
      }
    }),
    PrismaModule,
    ExamTypesModule,
    AuthModule
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule { }

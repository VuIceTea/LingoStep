import { Module } from '@nestjs/common';
import { MailModule } from '@nestjs/mail';
import { verificationMailOptions } from './email-verification.config.js';
import { EmailVerificationService } from './email-verification.service.js';
import { EmailVerificationController } from './email-verification.controller.js';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { MeController } from './me.controller.js';
import { JwtAuthProvider } from './jwt-auth.provider.js';
import { PrismaRefreshTokenStore } from './refresh-token.store.js';

@Module({
  imports: [PrismaModule, MailModule.forRootAsync({ useFactory: () => verificationMailOptions() })],
  controllers: [AuthController, MeController, EmailVerificationController],
  providers: [AuthService, JwtAuthProvider, PrismaRefreshTokenStore, EmailVerificationService],
})

export class AuthModule { }
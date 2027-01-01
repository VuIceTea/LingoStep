import {TrustedDevicesController} from './trusted-devices.controller.js';
import { LoginProtectionController, LoginIpGuard } from './login-protection.js';
import { SecurityPolicyController } from './security-policy.controller.js';
import { MfaController } from './mfa.controller.js';
import { SettingsService } from './settings.service.js';
import { SettingsController } from './settings.controller.js';
import { PasswordResetController } from './password-reset.controller.js';
import { PasswordResetService } from './password-reset.service.js';
import { SocialController } from './social.controller.js';
import { SocialService } from './social.service.js';
import { Module } from '@nestjs/common';
import { MailWorker } from './system-mail.js';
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
  exports: [MailModule,PasswordResetService,EmailVerificationService],
  imports: [
    PrismaModule,
    MailModule.forRootAsync({ useFactory: () => verificationMailOptions() }),
  ],
  controllers: [TrustedDevicesController,
    LoginProtectionController,
    SecurityPolicyController,
    MfaController,
    SettingsController,
    PasswordResetController,
    SocialController,
    AuthController,
    MeController,
    EmailVerificationController,
  ],
  providers: [MailWorker,
    LoginIpGuard,
    SettingsService,
    PasswordResetService,
    SocialService,
    AuthService,
    JwtAuthProvider,
    PrismaRefreshTokenStore,
    EmailVerificationService,
  ],
})
export class AuthModule {}

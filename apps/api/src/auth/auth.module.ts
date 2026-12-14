import { Module } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';;
import { PrismaModule } from '../prisma/prisma.module.js';
import { MeController } from './me.controller.js';
import { JwtAuthProvider } from './jwt-auth.provider.js';
import { PrismaRefreshTokenStore } from './refresh-token.store.js';

@Module({
  imports: [PrismaModule],
  controllers: [AuthController, MeController],
  providers: [AuthService, JwtAuthProvider, PrismaRefreshTokenStore],
})

export class AuthModule { }
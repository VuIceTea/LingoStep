import { Module } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';;
import { PrismaModule } from '../prisma/prisma.module.js';
import { PasswordHasher } from '@nestjs/authentication';

@Module({
  imports: [PrismaModule],
  controllers: [AuthController],
  providers: [AuthService, { provide: PasswordHasher, useFactory: () => new PasswordHasher() }],
})
export class AuthModule { }

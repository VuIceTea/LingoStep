import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { CredentialsController } from './credentials.controller.js';
import { CredentialsService } from './credentials.service.js';
@Module({ imports: [PrismaModule], controllers: [CredentialsController], providers: [CredentialsService] })
export class CredentialsModule {}

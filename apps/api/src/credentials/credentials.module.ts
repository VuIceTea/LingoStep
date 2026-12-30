import { AdminCredentialsService } from './admin-credentials.service.js';
import { CredentialAnchorService } from './credential-anchor.service.js';
import { CredentialAnchorWorker } from './credential-anchor.worker.js';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { CredentialsController } from './credentials.controller.js';
import { AdminCredentialsController } from './admin-credentials.controller.js';
import { CredentialsService } from './credentials.service.js';
@Module({
  imports: [PrismaModule],
  controllers: [CredentialsController, AdminCredentialsController],
  providers: [
    AdminCredentialsService,
    CredentialsService,
    CredentialAnchorService,
    CredentialAnchorWorker,
  ],
})
export class CredentialsModule {}

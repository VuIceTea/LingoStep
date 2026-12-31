import { VnpayController } from './vnpay.controller.js';
import { VnpayService } from './vnpay.service.js';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { EnrollmentsController } from './enrollments.controller.js';
import { EnrollmentsService } from './enrollments.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [EnrollmentsController, VnpayController],
  providers: [EnrollmentsService, VnpayService],
  exports: [EnrollmentsService],
})
export class EnrollmentsModule {}

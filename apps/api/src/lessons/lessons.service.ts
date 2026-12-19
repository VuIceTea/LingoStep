import { Injectable } from '@nestjs/common';
import { EnrollmentsService } from '../enrollments/enrollments.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class LessonsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly enrollments: EnrollmentsService,
  ) {}
}

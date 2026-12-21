import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class TestAttemptsService {
  constructor(private readonly prisma: PrismaService) {}

  async findOwned(userId: string, attemptId: string) {
    const attempt = await this.prisma.attempt.findUnique({
      where: { id: attemptId, user_id: userId },
      select: {
        id: true,
        test_version_id: true,
        mode: true,
        status: true,
        started_at: true,
        deadline_at: true,
        revision: true,
      },
    });
    if (!attempt) throw new NotFoundException('Không tìm thấy lượt thi.');
    return attempt;
  }
}

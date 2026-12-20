import { ConflictException, Injectable, NotFoundException, } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateTestVersionDto } from './dto/create-test-version.dto.js';

@Injectable()
export class TestVersionsService {
  constructor(private readonly prisma: PrismaService) { }

  async create(testId: string, dto: CreateTestVersionDto) {
    // Concurrent requests can read the same maximum. Retry with a fresh snapshot.
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        return await this.prisma.$transaction(
          (tx) => this.createDraft(tx, testId, dto),
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
      } catch (error) {
        if (
          !(error instanceof Prisma.PrismaClientKnownRequestError) ||
          !['P2002', 'P2034'].includes(error.code)
        )
          throw error;
      }
    }
    throw new ConflictException('Phiên bản vừa thay đổi. Vui lòng thử lại.');
  }

  private async createDraft(
    tx: Prisma.TransactionClient,
    testId: string,
    { durationSeconds }: CreateTestVersionDto,
  ) {
    const test = await tx.test.findUnique({
      where: { id: testId },
      select: {
        title: true,
        archived_at: true,
        testVersions: {
          orderBy: { version_no: 'desc' },
          take: 1,
          select: { version_no: true },
        },
      },
    });
    if (!test) throw new NotFoundException('Không tìm thấy đề thi.');
    if (test.archived_at)
      throw new ConflictException('Hãy khôi phục đề thi trước khi tạo phiên bản.',);
    const version = (test.testVersions[0]?.version_no ?? 0) + 1;
    if (version > 2_147_483_647)
      throw new ConflictException('Đã đạt giới hạn số phiên bản của đề thi.');
    return tx.testVersion.create({
      data: {
        test_id: testId,
        version_no: version,
        status: 'draft',
        title_snapshot: test.title,
        duration_seconds: durationSeconds,
        scoring_config: {},
        published_at: null,
      },
      select: {
        id: true,
        test_id: true,
        version_no: true,
        status: true,
        title_snapshot: true,
        duration_seconds: true,
        scoring_config: true,
        published_at: true,
        created_at: true,
        updated_at: true,
      },
    });
  }
}

import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateTestVersionDto } from './dto/create-test-version.dto.js';
import type { QueryTestVersionDto } from './dto/query-test-version.dto.js';
import type { UpdateTestVersionDto } from './dto/update-test-version.dto.js';
import { checkPublication } from './publish-check.js';

const versionSummary = {
  id: true,
  test_id: true,
  version_no: true,
  status: true,
  title_snapshot: true,
  duration_seconds: true,
  published_at: true,
  created_at: true,
  updated_at: true,
  _count: { select: { testSections: true } },
} satisfies Prisma.TestVersionSelect;

@Injectable()
export class TestVersionsService {
  constructor(private readonly prisma: PrismaService) {}

  checkPublication(testId: string, versionId: string) {
    return this.prisma.$transaction(
      (tx) => checkPublication(tx, testId, versionId),
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async publish(testId: string, versionId: string) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const check = await checkPublication(tx, testId, versionId);
          if (!check.can_publish) {
            throw new ConflictException({
              statusCode: 409,
              error: 'Conflict',
              message: 'Phiên bản chưa đủ điều kiện xuất bản.',
              ...check,
            });
          }
          const now = new Date();
          // Concurrent publications for the same test must contend on the same row,
          // even when there is no previously published version.
          await tx.test.update({
            where: { id: testId, archived_at: null },
            data: { updated_at: now },
            select: { id: true },
          });
          await tx.testVersion.updateMany({
            where: { test_id: testId, status: 'published' },
            data: { status: 'archived', updated_at: now },
          });
          return tx.testVersion.update({
            where: { id: versionId, test_id: testId, status: 'draft' },
            data: { status: 'published', published_at: now, updated_at: now },
            select: { ...versionSummary, scoring_config: true },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2034', 'P2025', 'P2002'].includes(error.code)
      ) {
        throw new ConflictException(
          'Dữ liệu đề thi vừa thay đổi. Hãy kiểm tra lại trước khi xuất bản.',
        );
      }
      throw error;
    }
  }

  async findAllForAdmin(
    testId: string,
    { page, limit, status }: QueryTestVersionDto,
  ) {
    const where: Prisma.TestVersionWhereInput = status ? { status } : {};
    const test = await this.prisma.$transaction(
      (tx) =>
        tx.test.findUnique({
          where: { id: testId },
          select: {
            testVersions: {
              where,
              orderBy: { version_no: 'desc' },
              skip: (page - 1) * limit,
              take: limit,
              select: versionSummary,
            },
            _count: { select: { testVersions: { where } } },
          },
        }),
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    if (!test) throw new NotFoundException('Không tìm thấy đề thi.');
    const total = test._count.testVersions;
    const totalPages = Math.ceil(total / limit);
    return {
      data: test.testVersions,
      meta: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }

  async findOneForAdmin(testId: string, versionId: string) {
    const version = await this.prisma.testVersion.findUnique({
      where: { id: versionId, test_id: testId },
      select: { ...versionSummary, scoring_config: true },
    });
    if (!version)
      throw new NotFoundException('Không tìm thấy phiên bản thuộc đề thi này.');
    return version;
  }

  async update(testId: string, versionId: string, dto: UpdateTestVersionDto) {
    const key = { id: versionId, test_id: testId };
    try {
      return await this.prisma.testVersion.update({
        where: { ...key, status: 'draft', test: { archived_at: null } },
        data: {
          ...(dto.titleSnapshot !== undefined && {
            title_snapshot: dto.titleSnapshot,
          }),
          ...(dto.durationSeconds !== undefined && {
            duration_seconds: dto.durationSeconds,
          }),
          ...(dto.scoringConfig !== undefined && {scoring_config:dto.scoringConfig}),
          updated_at: new Date(),
        },
        select: { ...versionSummary, scoring_config: true },
      });
    } catch (error) {
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== 'P2025'
      )
        throw error;
      const existing = await this.prisma.testVersion.findUnique({
        where: key,
        select: { id: true },
      });
      if (!existing)
        throw new NotFoundException(
          'Không tìm thấy phiên bản thuộc đề thi này.',
        );
      throw new ConflictException(
        'Chỉ có thể chỉnh sửa bản nháp của đề thi chưa lưu trữ.',
      );
    }
  }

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
      throw new ConflictException(
        'Hãy khôi phục đề thi trước khi tạo phiên bản.',
      );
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

import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateTestSectionDto } from './dto/create-test-section.dto.js';

const sectionFields = {
  id: true,
  test_version_id: true,
  code: true,
  title: true,
  skill: true,
  position: true,
  suggested_seconds: true,
  grading_mode: true,
} satisfies Prisma.TestSectionSelect;

const sectionSummary = {
  ...sectionFields,
  _count: { select: { questionGroups: true } },
} satisfies Prisma.TestSectionSelect;

@Injectable()
export class TestSectionsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllForAdmin(testId: string, versionId: string) {
    const version = await this.prisma.testVersion.findUnique({
      where: { id: versionId, test_id: testId },
      select: {
        testSections: { orderBy: { position: 'asc' }, select: sectionSummary },
      },
    });
    if (!version)
      throw new NotFoundException('Không tìm thấy phiên bản thuộc đề thi này.');
    return version.testSections;
  }

  async findOneForAdmin(testId: string, versionId: string, sectionId: string) {
    const section = await this.prisma.testSection.findUnique({
      where: {
        id: sectionId,
        test_version_id: versionId,
        testVersion: { test_id: testId },
      },
      select: { ...sectionSummary, rubric_config: true },
    });
    if (!section)
      throw new NotFoundException(
        'Không tìm thấy phần thi trong phiên bản của đề thi này.',
      );
    return section;
  }

  async create(testId: string, versionId: string, dto: CreateTestSectionDto) {
    const key = { id: versionId, test_id: testId };
    try {
      return await this.prisma.$transaction(async (tx) => {
        // Lock the editable draft until the section and timestamp are committed together.
        await tx.testVersion.update({
          where: { ...key, status: 'draft', test: { archived_at: null } },
          data: { updated_at: new Date() },
          select: { id: true },
        });
        return tx.testSection.create({
          data: {
            test_version_id: versionId,
            code: dto.code,
            title: dto.title,
            skill: dto.skill,
            position: dto.position,
            suggested_seconds: dto.suggestedSeconds ?? null,
            grading_mode: dto.gradingMode,
          },
          select: { ...sectionFields, rubric_config: true },
        });
      });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError)) throw error;
      if (error.code === 'P2002')
        throw new ConflictException(
          'Mã hoặc vị trí phần thi đã tồn tại trong phiên bản này.',
        );
      if (error.code === 'P2025') {
        const existing = await this.prisma.testVersion.findUnique({
          where: key,
          select: { id: true },
        });
        if (!existing)
          throw new NotFoundException(
            'Không tìm thấy phiên bản thuộc đề thi này.',
          );
        throw new ConflictException(
          'Chỉ có thể thêm phần thi vào bản nháp của đề thi chưa lưu trữ.',
        );
      }
      if (error.code === 'P2034' || error.code === 'P2003')
        throw new ConflictException('Dữ liệu vừa thay đổi. Vui lòng thử lại.');
      throw error;
    }
  }
}

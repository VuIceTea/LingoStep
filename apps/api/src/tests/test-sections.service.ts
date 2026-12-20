import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateTestSectionDto } from './dto/create-test-section.dto.js';
import type { UpdateTestSectionDto } from './dto/update-test-section.dto.js';
import { writeDraft } from './write-draft.js';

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

  create(testId: string, versionId: string, dto: CreateTestSectionDto) {
    return this.writeDraft(testId, versionId, (tx) =>
      tx.testSection.create({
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
      }),
    );
  }

  update(
    testId: string,
    versionId: string,
    sectionId: string,
    dto: UpdateTestSectionDto,
  ) {
    return this.writeDraft(testId, versionId, async (tx) => {
      try {
        return await tx.testSection.update({
          where: { id: sectionId, test_version_id: versionId },
          data: {
            code: dto.code,
            title: dto.title,
            skill: dto.skill,
            suggested_seconds: dto.suggestedSeconds,
            grading_mode: dto.gradingMode,
          },
          select: { ...sectionSummary, rubric_config: true },
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2025'
        ) {
          throw new NotFoundException(
            'Không tìm thấy phần thi trong phiên bản này.',
          );
        }
        throw error;
      }
    });
  }

  reorder(testId: string, versionId: string, sectionIds: string[]) {
    return this.writeDraft(testId, versionId, async (tx) => {
      const where = { test_version_id: versionId };
      const list = () =>
        tx.testSection.findMany({
          where,
          orderBy: { position: 'asc' },
          select: sectionSummary,
        });
      const rows = await list();
      const positions = new Map(rows.map((row) => [row.id, row.position]));
      if (
        rows.length !== sectionIds.length ||
        sectionIds.some((id) => !positions.has(id))
      ) {
        throw new BadRequestException(
          'Danh sách phải chứa đầy đủ phần thi của phiên bản này.',
        );
      }
      const moves = sectionIds
        .map((id, i) => ({ id, position: i + 1 }))
        .filter(({ id, position }) => positions.get(id) !== position);
      if (!moves.length) return rows;
      // Temporarily free occupied positions so swaps respect the unique index.
      await tx.testSection.updateMany({
        where: { ...where, id: { in: moves.map((move) => move.id) } },
        data: { position: { multiply: -1 } },
      });
      for (const { id, position } of moves) {
        await tx.testSection.update({
          where: { id, ...where },
          data: { position },
          select: { id: true },
        });
      }
      return list();
    });
  }

  private async writeDraft<T>(
    testId: string,
    versionId: string,
    write: (tx: Prisma.TransactionClient) => Promise<T>,
  ) {
    return writeDraft(
      this.prisma,
      testId,
      versionId,
      'Mã hoặc vị trí phần thi đã tồn tại trong phiên bản này.',
      write,
    );
  }
}

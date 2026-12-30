import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { readStructure, saveStructure } from './structure.service.js';
import type { StructureDto } from './dto/structure.dto.js';
import { CourseStatus } from '../common/enums/course-status.enum.js';
import { ExamTypeStatus } from '../common/enums/exam-type-status.enum.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateTestDto } from './dto/create-test.dto.js';
import type { QueryAdminTestDto } from './dto/query-admin-test.dto.js';

import type { UpdateTestDto } from './dto/update-test.dto.js';

const duplicateSlug = 'Slug đề thi đã tồn tại trong loại kỳ thi này.';
const testFields = {
  id: true,
  exam_type_id: true,
  owner_id: true,
  title: true,
  slug: true,
  archived_at: true,
  created_at: true,
  updated_at: true,
} satisfies Prisma.TestSelect;

const adminSummary = {
  ...testFields,
  exam_type: { select: { id: true, code: true, name: true } },
  owner: { select: { id: true, display_name: true } },
} satisfies Prisma.TestSelect;

@Injectable()
export class TestsService {
  constructor(private readonly prisma: PrismaService) {}

  structure(id: string, versionId?: string) {
    return readStructure(this.prisma, id, versionId);
  }
  saveStructure(id: string, input: StructureDto) {
    return saveStructure(this.prisma, id, input);
  }
  async findAllForAdmin({
    search,
    examTypeId,
    archived,
    page,
    limit,
  }: QueryAdminTestDto) {
    const where: Prisma.TestWhereInput = {};
    if (examTypeId) where.exam_type_id = examTypeId;
    if (archived !== undefined)
      where.archived_at = archived === 'true' ? { not: null } : null;
    if (search) {
      // Match literal characters rather than PostgreSQL LIKE wildcards.
      const keyword = search.replace(/[\\%_]/g, (char) => '\\' + char);
      where.title = { contains: keyword, mode: 'insensitive' };
    }
    const [data, total] = await this.prisma.$transaction(
      [
        this.prisma.test.findMany({
          where,
          select: {
            ...adminSummary,
            testVersions: {
              orderBy: { version_no: 'desc' },
              take: 1,
              select: {
                version_no: true,
                testSections: {
                  select: {
                    questionGroups: {
                      select: { _count: { select: { questions: true } } },
                    },
                  },
                },
              },
            },
          },
          skip: (page - 1) * limit,
          take: limit,
          orderBy: [{ created_at: 'desc' }, { id: 'asc' }],
        }),
        this.prisma.test.count({ where }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    const totalPages = Math.ceil(total / limit);
    return {
      data: data.map(({ testVersions, ...test }) => {
        const latest = testVersions[0],
          sections = latest?.testSections ?? [];
        return {
          ...test,
          version_no: latest?.version_no ?? null,
          section_count: sections.length,
          question_count: sections.reduce(
            (sum, s) =>
              s.questionGroups.reduce((n, g) => n + g._count.questions, sum),
            0,
          ),
        };
      }),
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

  async findOneForAdmin(id: string) {
    const test = await this.prisma.test.findUnique({
      where: { id },
      select: { ...adminSummary, _count: { select: { testVersions: true } } },
    });
    if (!test) throw new NotFoundException('Không tìm thấy đề thi.');
    return test;
  }

  async create(dto: CreateTestDto, ownerId: string) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const examType = await tx.examType.findUnique({
            where: { id: dto.examTypeId, status: ExamTypeStatus.ACTIVE },
            select: { id: true },
          });
          if (!examType)
            throw new NotFoundException(
              'Không tìm thấy loại kỳ thi đang hoạt động.',
            );
          return tx.test.create({
            data: {
              exam_type_id: examType.id,
              owner_id: ownerId,
              title: dto.title,
              slug: dto.slug,
            },
            select: testFields,
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') throw new ConflictException(duplicateSlug);
        if (error.code === 'P2003' || error.code === 'P2034')
          throw new ConflictException(
            'Dữ liệu liên quan vừa thay đổi. Vui lòng thử lại.',
          );
      }
      throw error;
    }
  }

  update(id: string, dto: UpdateTestDto) {
    return this.modify(
      { id, archived_at: null },
      { ...dto, updated_at: new Date() },
      'Hãy khôi phục đề thi trước khi chỉnh sửa.',
    );
  }

  archive(id: string) {
    const now = new Date();
    const published = { status: CourseStatus.PUBLISHED };
    return this.modify(
      {
        id,
        archived_at: null,
        final_courses: { none: published },
        practice_lessons: { none: { course: published } },
      },
      { archived_at: now, updated_at: now },
      'Đề thi đã lưu trữ hoặc đang được sử dụng trong khóa học đã xuất bản.',
    );
  }

  restore(id: string) {
    return this.modify(
      { id, archived_at: { not: null } },
      { archived_at: null, updated_at: new Date() },
      'Đề thi chưa được lưu trữ.',
    );
  }

  private async modify(
    where: Prisma.TestWhereUniqueInput & { id: string },
    data: Prisma.TestUpdateInput,
    conflict: string,
  ) {
    try {
      return await this.prisma.test.update({ where, data, select: testFields });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') throw new ConflictException(duplicateSlug);
        if (error.code === 'P2025') {
          const existing = await this.prisma.test.findUnique({
            where: { id: where.id },
            select: { id: true },
          });
          if (!existing) throw new NotFoundException('Không tìm thấy đề thi.');
          throw new ConflictException(conflict);
        }
      }
      throw error;
    }
  }
}

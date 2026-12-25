import { randomUUID } from 'node:crypto';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { CourseStatus } from '../common/enums/course-status.enum.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CoursesService } from './courses.service.js';

describe('CoursesService', () => {
  const id = randomUUID(),
    ownerId = randomUUID();
  const dto = {
    examTypeId: randomUUID(),
    title: 'TOEIC 650',
    slug: 'toeic-650',
    description: 'Listening and reading',
  };
  const course = {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  };
  const examType = { findUnique: vi.fn() };
  const prisma = { course, examType, $transaction: vi.fn() };
  let service: CoursesService;
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [CoursesService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get(CoursesService);
  });
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('creates a draft owned by the caller only for an active exam type', async () => {
    examType.findUnique.mockResolvedValue({ id: dto.examTypeId });
    course.create.mockResolvedValue({ id });
    expect(await service.create(dto, ownerId)).toEqual({ id });
    expect(examType.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: dto.examTypeId, status: 'active' },
      }),
    );
    expect(course.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          title: dto.title,
          slug: dto.slug,
          description: dto.description,
          exam_type_id: dto.examTypeId,
          owner_id: ownerId,
          status: 'draft',
        },
      }),
    );
  });
  it('does not write if the exam type is missing or inactive', async () => {
    examType.findUnique.mockResolvedValue(null);
    await expect(service.create(dto, ownerId)).rejects.toThrow(
      NotFoundException,
    );
    expect(course.create).not.toHaveBeenCalled();
  });
  it('propagates unexpected storage errors instead of returning them as data', async () => {
    const error = new Error('Storage unavailable');
    examType.findUnique.mockResolvedValue({ id: dto.examTypeId });
    course.create.mockRejectedValue(error);
    course.update.mockRejectedValue(error);
    await expect(service.create(dto, ownerId)).rejects.toBe(error);
    await expect(service.update(id, { title: dto.title })).rejects.toBe(error);
  });
  it('keeps untouched fields out of a partial edit and updates the timestamp', async () => {
    await service.update(id, { title: dto.title });
    const args = course.update.mock.calls[0][0];
    expect(args.where).toEqual({ id });
    expect(args.data).toEqual({
      title: dto.title,
      updated_at: expect.any(Date),
    });
  });
  it('never selects private account data in a public lookup', async () => {
    course.findUnique.mockResolvedValue({ id });
    await service.findOne(dto.slug);
    const args = course.findUnique.mock.calls[0][0];
    expect(args.where).toEqual({
      slug: dto.slug,
      status: 'published',
      exam_type: { status: 'active' },
    });
    expect(args.select).toEqual({
      id: true,
      title: true,
      slug: true,
      description: true,
      overview: true, price: true, level: true, cover: true, skills: true,
      lessions: {
        orderBy: { position: "asc" },
        select: { id: true, title: true, position: true },
      },
      created_at: true,
      updated_at: true,
      exam_type: { select: { id: true, code: true, name: true } },
    });
  });
  it('limits admin owner details to id, name and email', async () => {
    course.findUnique.mockResolvedValue({ id });
    await service.findOneForAdmin(id);
    const args = course.findUnique.mock.calls[0][0];
    expect(args.where).toEqual({ id });
    expect(args.select.owner).toEqual({
      select: { id: true, display_name: true, email: true },
    });
  });
  it('uses the same filters for public results and total count', async () => {
    prisma.$transaction.mockResolvedValue([[{ id }], 21]);
    const page = await service.findAll({
      page: 3,
      limit: 10,
      search: 'toeic',
      examTypeId: dto.examTypeId,
    });
    const args = course.findMany.mock.calls[0][0];
    expect(args.where).toMatchObject({
      exam_type_id: dto.examTypeId,
      status: 'published',
    });
    expect(course.count).toHaveBeenCalledWith({ where: args.where });
    expect(page.meta).toMatchObject({
      totalPages: 3,
      hasNextPage: false,
      hasPreviousPage: true,
    });
  });
  it('allows admins to filter by owner without restricting course status', async () => {
    prisma.$transaction.mockResolvedValue([[], 0]);
    await service.findAllForAdmin({ page: 1, limit: 20, ownerId });
    expect(course.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { owner_id: ownerId } }),
    );
    expect(course.count).toHaveBeenCalledWith({ where: { owner_id: ownerId } });
  });

  describe('updateStatus', () => {
    const { DRAFT, PUBLISHED, ARCHIVED } = CourseStatus;
    function existing(
      status: CourseStatus,
      lessons = 1,
      examStatus = 'active',
    ) {
      course.findUnique.mockResolvedValue({
        id,
        status,
        exam_type: { status: examStatus },
        _count: { lessions: lessons },
      });
    }
    it.each([
      [DRAFT, PUBLISHED],
      [PUBLISHED, DRAFT],
      [PUBLISHED, ARCHIVED],
      [ARCHIVED, DRAFT],
    ])('allows %s -> %s with a guarded write', async (from, status) => {
      existing(from);
      course.update.mockResolvedValue({ id, status });
      expect(await service.updateStatus(id, { status })).toEqual({
        id,
        status,
      });
      const args = course.update.mock.calls[0][0];
      const where =
        status === PUBLISHED
          ? {
              id,
              status: from,
              exam_type: { status: 'active' },
              lessions: { some: {} },
            }
          : { id, status: from };
      expect(args.where).toEqual(where);
      expect(args.data).toEqual({ status, updated_at: expect.any(Date) });
    });
    it.each([
      [DRAFT, DRAFT],
      [DRAFT, ARCHIVED],
      [PUBLISHED, PUBLISHED],
      [ARCHIVED, ARCHIVED],
      [ARCHIVED, PUBLISHED],
    ])('rejects %s -> %s before writing', async (from, status) => {
      existing(from);
      await expect(service.updateStatus(id, { status })).rejects.toThrow(
        ConflictException,
      );
      expect(course.update).not.toHaveBeenCalled();
    });
    it('can unpublish an empty course with an inactive exam type', async () => {
      existing(PUBLISHED, 0, 'inactive');
      await service.updateStatus(id, { status: DRAFT });
      expect(course.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id, status: PUBLISHED } }),
      );
    });
    it('reports a conflict when the record changed after it was read', async () => {
      existing(DRAFT);
      course.update.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('stale row', {
          code: 'P2025',
          clientVersion: Prisma.prismaVersion.client,
        }),
      );
      await expect(
        service.updateStatus(id, { status: PUBLISHED }),
      ).rejects.toThrow(ConflictException);
    });
  });
});

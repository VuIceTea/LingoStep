import { randomUUID } from 'node:crypto';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { EnrollmentsService } from './enrollments.service.js';

describe('EnrollmentsService', () => {
  const user = randomUUID(),
    id = randomUUID(),
    key = { user_id: user, course_id: id };
  const available = { status: 'published', exam_type: { status: 'active' } };
  const accessible = {
    user_id: user,
    status: { in: ['active', 'completed'] },
    course: available,
  };
  const course = { findUnique: vi.fn() };
  const enrollment = {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  };
  const prisma = { course, enrollment, $transaction: vi.fn() };
  let service: EnrollmentsService;
  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      providers: [
        EnrollmentsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = mod.get(EnrollmentsService);
  });
  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (work) =>
      Array.isArray(work) ? Promise.all(work) : work({ course, enrollment }),
    );
    course.findUnique.mockResolvedValue({ id });
    enrollment.findUnique.mockResolvedValue(null);
  });
  it('requires a published course and active exam type before writing', async () => {
    course.findUnique.mockResolvedValue(null);
    await expect(service.enroll(user, id)).rejects.toThrow(NotFoundException);
    expect(course.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id, ...available } }),
    );
    expect(enrollment.create).not.toHaveBeenCalled();
    expect(enrollment.update).not.toHaveBeenCalled();
  });
  it('sets completed_at to null and uses the authenticated user', async () => {
    await service.enroll(user, id);
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: 'Serializable',
    });
    expect(enrollment.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { user_id_course_id: key } }),
    );
    expect(enrollment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          ...key,
          status: 'active',
          completed_at: null,
          enrolled_at: expect.any(Date),
          updated_at: expect.any(Date),
        },
      }),
    );
  });
  it.each(['active', 'completed'])(
    'preserves %s registrations',
    async (status) => {
      enrollment.findUnique.mockResolvedValue({ id: randomUUID(), status });
      await expect(service.enroll(user, id)).rejects.toThrow(ConflictException);
      expect(enrollment.create).not.toHaveBeenCalled();
      expect(enrollment.update).not.toHaveBeenCalled();
    },
  );
  it('reactivates only the matching cancelled record', async () => {
    const previous = randomUUID();
    enrollment.findUnique.mockResolvedValue({
      id: previous,
      status: 'cancelled',
    });
    await service.enroll(user, id);
    expect(enrollment.create).not.toHaveBeenCalled();
    expect(enrollment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: previous, ...key, status: 'cancelled' },
        data: expect.objectContaining({ status: 'active', completed_at: null }),
      }),
    );
  });
  it.each(['P2002', 'P2034', 'P2025'])(
    'maps concurrent changes (%s) to a conflict',
    async (code) => {
      prisma.$transaction.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('test', {
          code,
          clientVersion: Prisma.prismaVersion.client,
        }),
      );
      await expect(service.enroll(user, id)).rejects.toThrow(ConflictException);
    },
  );
  it('does not mask unexpected errors', async () => {
    const error = new Error('unavailable');
    enrollment.create.mockRejectedValue(error);
    await expect(service.enroll(user, id)).rejects.toBe(error);
  });
  it('restricts access to this account and an available course', async () => {
    enrollment.findFirst.mockResolvedValue(null);
    expect(await service.hasAccess(user, id)).toBe(false);
    expect(enrollment.findFirst).toHaveBeenCalledWith({
      where: { ...accessible, course_id: id },
      select: { id: true },
    });
  });
  it('counts only visible registrations and paginates consistently', async () => {
    enrollment.findMany.mockResolvedValue([]);
    enrollment.count.mockResolvedValue(21);
    const { meta } = await service.listMine(user, { page: 3, limit: 10 });
    expect(enrollment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: accessible,
        skip: 20,
        take: 10,
        orderBy: [{ enrolled_at: 'desc' }, { id: 'asc' }],
      }),
    );
    expect(enrollment.count).toHaveBeenCalledWith({ where: accessible });
    expect(meta).toEqual({
      page: 3,
      limit: 10,
      total: 21,
      totalPages: 3,
      hasPreviousPage: true,
      hasNextPage: false,
    });
  });
  it('cancels only an active registration owned by the caller', async () => {
    enrollment.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.cancel(user, id)).rejects.toThrow(NotFoundException);
    expect(enrollment.updateMany).toHaveBeenCalledWith({
      where: { ...key, status: 'active' },
      data: { status: 'cancelled', updated_at: expect.any(Date) },
    });
  });
});

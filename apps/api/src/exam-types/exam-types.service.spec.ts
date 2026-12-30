import { Test } from '@nestjs/testing';
import { ExamTypesService } from './exam-types.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ExamTypeStatus } from '../common/enums/exam-type-status.enum.js';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';

describe('ExamTypesService', () => {
  let service: ExamTypesService;

  const mockPrisma = {
    examType: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    $transaction: vi.fn(),
  };

  function createPrismaError(code: string) {
    return new Prisma.PrismaClientKnownRequestError(
      `Mock Prisma error: ${code}`,
      {
        code,
        clientVersion: Prisma.prismaVersion.client,
      },
    );
  }

  beforeEach(async () => {
    vi.resetAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        ExamTypesService,
        {
          provide: PrismaService,
          useValue: mockPrisma,
        },
      ],
    }).compile();
    service = module.get<ExamTypesService>(ExamTypesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findOne', () => {
    it('should return an active exam type', async () => {
      const examType = {
        id: 'exam-01',
        code: 'TOEIC',
        name: 'TOEIC Listening & Reading',
      };
      mockPrisma.examType.findUnique.mockResolvedValue(examType);
      const result = await service.findOne('exam-01');
      expect(result).toEqual(examType);
      expect(mockPrisma.examType.findUnique).toHaveBeenCalledWith({
        where: {
          id: 'exam-01',
          status: ExamTypeStatus.ACTIVE,
        },
        select: {
          id: true,
          code: true,
          name: true,
        },
      });
    });

    it('should throw NotFoundException when exam type does not exist', async () => {
      mockPrisma.examType.findUnique.mockResolvedValue(null);

      await expect(service.findOne('exam-01')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findAllForAdmin', () => {
    it('includes linked course and test counts in admin lists and details', async () => {
      const row = { id: 'example', _count: { courses: 2, tests: 3 } };
      mockPrisma.$transaction.mockResolvedValue([[row], 1]);
      mockPrisma.examType.findUnique.mockResolvedValue(row);
      const page = await service.findAllForAdmin({ page: 1, limit: 20 });
      expect(page.data[0]._count).toEqual(row._count);
      expect(await service.findOneForAdmin(row.id)).toEqual(row);
      for (const call of [mockPrisma.examType.findMany, mockPrisma.examType.findUnique]) {
        expect(call.mock.calls[0][0].select._count.select).toEqual({ courses: true, tests: true });
      }
    });
    it('should search by code or name independently', async () => {
      const examTypes = [
        {
          id: 'exam-01',
          code: 'TOEIC-LR',
          name: 'TOEIC Listening & Reading',
          status: ExamTypeStatus.ACTIVE,
        },
      ];

      mockPrisma.$transaction.mockResolvedValue([examTypes, 1]);

      const result = await service.findAllForAdmin({
        search: 'listening',
        page: 1,
        limit: 10,
      });

      expect(mockPrisma.examType.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [
              {
                code: {
                  contains: 'listening',
                  mode: 'insensitive',
                },
              },
              {
                name: {
                  contains: 'listening',
                  mode: 'insensitive',
                },
              },
            ],
          },
          skip: 0,
          take: 10,
        }),
      );

      expect(result.data).toEqual(examTypes);
      expect(result.meta.total).toBe(1);
    });

    it('should calculate pagination correctly', async () => {
      mockPrisma.$transaction.mockResolvedValue([[], 25]);

      const result = await service.findAllForAdmin({
        page: 2,
        limit: 10,
      });

      expect(mockPrisma.examType.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 10,
          take: 10,
        }),
      );

      expect(result.meta).toEqual({
        page: 2,
        limit: 10,
        total: 25,
        totalPages: 3,
        hasNextPage: true,
        hasPreviousPage: true,
      });
    });
  });

  describe('create', () => {
    it('should throw ConflictException when exam type code already exists', async () => {
      const dto = {
        code: 'IELTS',
        name: 'IELTS Academic',
        status: ExamTypeStatus.ACTIVE,
      };
      mockPrisma.examType.create.mockRejectedValue(createPrismaError('P2002'));
      await expect(service.create(dto)).rejects.toThrow(ConflictException);
    });

    it('should rethrow unexpected errors', async () => {
      const dto = {
        code: 'IELTS',
        name: 'IELTS Academic',
        status: ExamTypeStatus.ACTIVE,
      };

      const error = new Error('Database connection failed');

      mockPrisma.examType.create.mockRejectedValue(error);

      await expect(service.create(dto)).rejects.toBe(error);
    });
  });

  describe('update', () => {
    it('should throw ConflictException when updating to an existing code', async () => {
      const id = 'exam-01';
      const dto = { code: 'IELTS' };
      mockPrisma.examType.update.mockRejectedValue(createPrismaError('P2002'));
      await expect(service.update(id, dto)).rejects.toThrow(ConflictException);
    });

    it('should throw NotFoundException when updating a missing exam type', async () => {
      const id = 'exam-01';
      const dto = { name: 'TOEIC Listening & Reading' };

      mockPrisma.examType.update.mockRejectedValue(createPrismaError('P2025'));

      await expect(service.update(id, dto)).rejects.toThrow(NotFoundException);
    });

    it('should rethrow unhandled Prisma errors', async () => {
      const id = 'exam-01';
      const dto = { name: 'TOEIC' };
      const error = createPrismaError('P2003');

      mockPrisma.examType.update.mockRejectedValue(error);

      await expect(service.update(id, dto)).rejects.toBe(error);
    });
  });

  describe('updateStatus', () => {
    it('should throw NotFoundException when exam type does not exist', async () => {
      const id = 'exam-01';
      const dto = { status: ExamTypeStatus.INACTIVE };

      mockPrisma.examType.update.mockRejectedValue(createPrismaError('P2025'));
      await expect(service.updateStatus(id, dto)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should rethrow unexpected errors', async () => {
      const id = 'exam-01';
      const dto = { status: ExamTypeStatus.ACTIVE };
      const error = new Error('Database connection failed');

      mockPrisma.examType.update.mockRejectedValue(error);

      await expect(service.updateStatus(id, dto)).rejects.toBe(error);
    });
  });
});

import { Test } from '@nestjs/testing';
import { ExamTypesService } from './exam-types.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ExamTypeStatus } from '../common/enums/exam-type-status.enum.js';
import { NotFoundException } from '@nestjs/common';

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
});

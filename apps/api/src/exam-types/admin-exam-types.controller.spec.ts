import { Test } from '@nestjs/testing';
import { ConflictException, NotFoundException, } from '@nestjs/common';
import { AdminExamTypesController } from './admin-exam-types.controller.js';
import { ExamTypesService } from './exam-types.service.js';
import { ExamTypeStatus } from '../common/enums/exam-type-status.enum.js';

describe('AdminExamTypesController', () => {
    let controller: AdminExamTypesController;

    const mockExamTypesService = {
        create: vi.fn(),
        findAllForAdmin: vi.fn(),
        findOneForAdmin: vi.fn(),
        update: vi.fn(),
        updateStatus: vi.fn(),
    };

    beforeEach(async () => {
        vi.resetAllMocks();

        const module = await Test.createTestingModule({
            controllers: [AdminExamTypesController],
            providers: [
                {
                    provide: ExamTypesService,
                    useValue: mockExamTypesService,
                },
            ],
        }).compile();
        controller = module.get<AdminExamTypesController>(AdminExamTypesController,);
    });

    it('should be defined', () => {
        expect(controller).toBeDefined();
    })

    describe('create', () => {
        it('should create an exam type', async () => {
            const dto = {
                code: 'TOEIC',
                name: 'TOEIC Listening & Reading',
                status: ExamTypeStatus.ACTIVE,
            };

            const examType = {
                id: 'exam-01',
                ...dto,
            };

            mockExamTypesService.create.mockResolvedValue(examType);
            const result = await controller.create(dto);

            expect(result).toEqual(examType);
            expect(mockExamTypesService.create,).toHaveBeenCalledWith(dto);
            expect(mockExamTypesService.create,).toHaveBeenCalledTimes(1);
        });

        it('should propagate ConflictException when code already exists', async () => {
            const dto = {
                code: 'TOEIC',
                name: 'TOEIC Listening & Reading',
                status: ExamTypeStatus.ACTIVE,
            };

            const error = new ConflictException('Mã kỳ thi đã tồn tại.',);
            mockExamTypesService.create.mockRejectedValue(error);

            await expect(controller.create(dto),).rejects.toBe(error);
            expect(mockExamTypesService.create,).toHaveBeenCalledWith(dto);
        });
    });

    describe('findAllForAdmin', () => {
        it('should forward search, filtering and pagination parameters', async () => {
            const query = {
                search: 'toeic',
                status: ExamTypeStatus.ACTIVE,
                page: 1,
                limit: 10,
            };
            const response = {
                data: [
                    {
                        id: 'exam-01',
                        code: 'TOEIC',
                        name: 'TOEIC Listening & Reading',
                        status: ExamTypeStatus.ACTIVE,
                    },
                ],
                meta: {
                    page: 1,
                    limit: 10,
                    total: 1,
                    totalPages: 1,
                    hasNextPage: false,
                    hasPreviousPage: false,
                },
            };

            mockExamTypesService.findAllForAdmin.mockResolvedValue(response,);

            const result = await controller.findAllForAdmin(query);
            expect(result).toEqual(response);
            expect(mockExamTypesService.findAllForAdmin,).toHaveBeenCalledWith(query);
        });
    });

    describe('findOneForAdmin', () => {
        it('should return an inactive exam type for admin', async () => {
            const id = 'exam-01';
            const examType = {
                id,
                code: 'TOEIC',
                name: 'TOEIC Listening & Reading',
                status: ExamTypeStatus.INACTIVE,
            };

            mockExamTypesService.findOneForAdmin.mockResolvedValue(examType,);
            const result = await controller.findOneForAdmin(id);

            expect(result).toEqual(examType);
            expect(mockExamTypesService.findOneForAdmin,).toHaveBeenCalledWith(id);
        });

        it('should propagate NotFoundException', async () => {
            const id = 'exam-01';
            const error = new NotFoundException('Không tìm thấy loại kỳ thi.',);

            mockExamTypesService.findOneForAdmin.mockRejectedValue(error,);

            await expect(controller.findOneForAdmin(id),).rejects.toBe(error);
        });
    });

    describe('update', () => {
        it('should update an exam type', async () => {
            const id = 'exam-01';
            const dto = { name: 'TOEIC Listening & Reading', };

            const updatedExamType = {
                id,
                code: 'TOEIC',
                name: dto.name,
                status: ExamTypeStatus.ACTIVE,
            };
            mockExamTypesService.update.mockResolvedValue(updatedExamType,);

            const result = await controller.update(id, dto);
            expect(result).toEqual(updatedExamType);
            expect(mockExamTypesService.update,).toHaveBeenCalledWith(id, dto);
            expect(mockExamTypesService.update,).toHaveBeenCalledTimes(1);
        });
    });

    describe('updateStatus', () => {
        it('should deactivate an exam type', async () => {
            const id = 'exam-01';
            const dto = { status: ExamTypeStatus.INACTIVE, };

            const updatedExamType = {
                id,
                code: 'TOEIC',
                name: 'TOEIC Listening & Reading',
                status: ExamTypeStatus.INACTIVE,
            };

            mockExamTypesService.updateStatus.mockResolvedValue(updatedExamType,);

            const result = await controller.updateStatus(id, dto);
            expect(result).toEqual(updatedExamType);
            expect(result.status).toBe(ExamTypeStatus.INACTIVE);
            expect(mockExamTypesService.updateStatus,).toHaveBeenCalledWith(id, dto);
        });
    });
});
import { Test } from "@nestjs/testing";
import { ExamTypesController } from "./exam-types.controller.js"
import { ExamTypesService } from "./exam-types.service.js";
import { NotFoundException } from "@nestjs/common";

describe('ExamTypesController', () => {
    let controller: ExamTypesController;
    const mockExamTypesService = {
        findAll: vi.fn(),
        findOne: vi.fn(),
    }

    beforeEach(async () => {
        vi.resetAllMocks();
        const module = await Test.createTestingModule({
            controllers: [ExamTypesController],
            providers: [
                {
                    provide: ExamTypesService,
                    useValue: mockExamTypesService
                }
            ]
        }).compile();
        controller = module.get<ExamTypesController>(ExamTypesController,);
    });

    it('should be defined', () => {
        expect(controller).toBeDefined();
    });

    describe('findAll', () => {
        it('should return a list of exam types', async () => {
            const examTypes = [
                {
                    id: 'exam-01',
                    code: 'TOEIC',
                    name: 'TOEIC Listening & Reading',
                },
                {
                    id: 'exam-02',
                    code: 'IELTS',
                    name: 'IELTS Academic',
                },
            ];
            mockExamTypesService.findAll.mockResolvedValue(examTypes);
            const result = await controller.findAll();

            expect(result).toEqual(examTypes);
            expect(mockExamTypesService.findAll,).toHaveBeenCalledTimes(1);
        });
    });

    describe('findOne', () => {
        it('should return an exam type by id', async () => {
            const id = 'exam-01';
            const examType = {
                id,
                code: 'TOEIC',
                name: 'TOEIC Listening & Reading',
            };

            mockExamTypesService.findOne.mockResolvedValue(examType);
            const result = await controller.findOne(id);

            expect(result).toEqual(examType);
            expect(mockExamTypesService.findOne,).toHaveBeenCalledWith(id);
            expect(mockExamTypesService.findOne,).toHaveBeenCalledTimes(1);
        });

        it('should propagate NotFoundException', async () => {
            const id = 'exam-01';
            const error = new NotFoundException('Không tìm thấy loại kỳ thi.',);

            mockExamTypesService.findOne.mockRejectedValue(error);

            await expect(controller.findOne(id),).rejects.toBe(error);
            expect(mockExamTypesService.findOne,).toHaveBeenCalledWith(id);
        });
    });
});
import { httpFixture, securityFixture } from './fixtures.js';
import { type INestApplication, StandardSchemaValidationPipe, } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('ExamTypes (e2e)', () => {
    let app: INestApplication<App>;

    const mockPrisma = {
        examType: {
            findMany: vi.fn(),
            findUnique: vi.fn(),
        },
    };

    beforeAll(async () => {
        const moduleFixture = await httpFixture(Test.createTestingModule({ imports: [AppModule] }))
            .overrideProvider(PrismaService)
            .useValue(Object.assign(mockPrisma, securityFixture(), { permissionRevision: { findFirst: async () => null } }))
            .compile();
        app = moduleFixture.createNestApplication();
        app.setGlobalPrefix('api/v1');
        app.useGlobalPipes(new StandardSchemaValidationPipe(),);
        await app.init();
    });

    beforeEach(() => {
        vi.resetAllMocks();
    });

    afterAll(async () => {
        await app?.close();
    });

    describe('GET /api/v1/exam-types', () => {
        it('should return active exam types', async () => {
            const examTypes = [
                {
                    id: '401511bf-9ab1-4149-9a4a-cacaa9325a0e',
                    code: 'TOEIC',
                    name: 'TOEIC Listening & Reading',
                },
                {
                    id: 'b34fe9f2-efaa-4acb-8a48-b1f5be2d4edd',
                    code: 'IELTS',
                    name: 'IELTS Academic',
                },
            ];
            mockPrisma.examType.findMany.mockResolvedValue(examTypes,);
            const response = await request(app.getHttpServer())
                .get('/api/v1/exam-types')
                .expect(200);

            expect(response.body).toEqual(examTypes);
            expect(mockPrisma.examType.findMany,).toHaveBeenCalledTimes(1);
            expect(mockPrisma.examType.findMany,).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: {
                        status: 'active',
                    },
                }),
            );
        });

        it('should return an empty array when no exam types exist', async () => {
            mockPrisma.examType.findMany.mockResolvedValue([]);
            const response = await request(app.getHttpServer())
                .get('/api/v1/exam-types')
                .expect(200);

            expect(response.body).toEqual([]);
            expect(response.body).toHaveLength(0);
        });
    });

    describe('GET /api/v1/exam-types/:id', () => {
        it('should return an exam type by id', async () => {
            const id = '401511bf-9ab1-4149-9a4a-cacaa9325a0e';
            const examType = {
                id,
                code: 'TOEIC',
                name: 'TOEIC Listening & Reading',
            };

            mockPrisma.examType.findUnique.mockResolvedValue(examType,);
            const response = await request(app.getHttpServer())
                .get(`/api/v1/exam-types/${id}`)
                .expect(200);
            expect(response.body).toEqual(examType);
            expect(mockPrisma.examType.findUnique,).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: {
                        id,
                        status: 'active',
                    },
                }),
            );
        });

        it('should return 400 when id is not a valid UUID', async () => {
            await request(app.getHttpServer())
                .get('/api/v1/exam-types/invalid-id')
                .expect(400);

            expect(mockPrisma.examType.findUnique,).not.toHaveBeenCalled();
        });

        it('should return 404 when exam type does not exist', async () => {
            const id = '401511bf-9ab1-4149-9a4a-cacaa9325a0e';
            mockPrisma.examType.findUnique.mockResolvedValue(null);
            const response = await request(app.getHttpServer())
                .get(`/api/v1/exam-types/${id}`)
                .expect(404);
            expect(response.body).toMatchObject({ statusCode: 404, message: 'Không tìm thấy loại kỳ thi.', });
            expect(mockPrisma.examType.findUnique,).toHaveBeenCalledTimes(1);
        });
    });

    describe('Admin exam types authentication', () => {
        it('should return 401 when accessing admin exam types without a token', async () => {
            await request(app.getHttpServer())
                .get('/api/v1/admin/exam-types')
                .expect(401);
            expect(mockPrisma.examType.findMany,).not.toHaveBeenCalled();
        });

        it('should return 401 when creating an exam type without a token', async () => {
            const dto = {
                code: 'TOEIC',
                name: 'TOEIC Listening & Reading',
                status: 'active',
            };
            await request(app.getHttpServer())
                .post('/api/v1/admin/exam-types')
                .send(dto)
                .expect(401);
        });

        it('should return 401 when access token is invalid', async () => {
            await request(app.getHttpServer())
                .get('/api/v1/admin/exam-types')
                .set('Authorization', 'Bearer invalid-token')
                .expect(401);
            expect(mockPrisma.examType.findMany,).not.toHaveBeenCalled();
        });
    });
});
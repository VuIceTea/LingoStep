import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { CoursesService } from './courses.service.js';
import { CoursesController } from './courses.controller.js';
import { AdminCoursesController } from './admin-courses.controller.js';
import { CourseStatus } from '../common/enums/course-status.enum.js';

describe('Course controllers', () => {
  const service = {
    findAll: vi.fn(),
    findOne: vi.fn(),
    findAllForAdmin: vi.fn(),
    findOneForAdmin: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateStatus: vi.fn(),
  };
  const id = randomUUID();
  const result = { id, title: 'TOEIC 650' };
  const page = { data: [result], meta: { total: 1 } };
  let courses: CoursesController;
  let admin: AdminCoursesController;
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [CoursesController, AdminCoursesController],
      providers: [{ provide: CoursesService, useValue: service }],
    }).compile();
    courses = module.get(CoursesController);
    admin = module.get(AdminCoursesController);
  });
  beforeEach(() => {
    vi.resetAllMocks();
  });
  it('forwards public search and pagination', async () => {
    const query = { page: 2, limit: 10, search: 'toeic' };
    service.findAll.mockResolvedValue(page);
    expect(await courses.findAll(query)).toBe(page);
    expect(service.findAll).toHaveBeenCalledWith(query);
  });
  it('looks up public details by slug', async () => {
    service.findOne.mockResolvedValue(result);
    expect(await courses.findOne('toeic-650')).toBe(result);
    expect(service.findOne).toHaveBeenCalledWith('toeic-650');
  });
  it('forwards admin filters', async () => {
    const query = {
      page: 1,
      limit: 5,
      status: CourseStatus.DRAFT,
      ownerId: randomUUID(),
    };
    service.findAllForAdmin.mockResolvedValue(page);
    const actor={id:randomUUID(),email:'admin@example.com',displayName:'Admin',roles:['admin'],emailVerified:true}
    expect(await admin.findAllForAdmin(query,actor)).toBe(page);
    await admin.findAllForAdmin(query,{...actor,roles:['teacher']})
    expect(service.findAllForAdmin).toHaveBeenLastCalledWith(query,actor.id)
    expect(service.findAllForAdmin).toHaveBeenCalledWith(query);
  });
  it('looks up admin details by id', async () => {
    service.findOneForAdmin.mockResolvedValue(result);
    expect(await admin.findOneForAdmin(id)).toBe(result);
    expect(service.findOneForAdmin).toHaveBeenCalledWith(id);
  });
  it('takes the owner ID from the authenticated account', async () => {
    const user = {
      id: randomUUID(),
      email: 'admin@example.com',
      displayName: 'Admin',
      roles: ['admin'],
      emailVerified: true,
    };
    const dto = {
      examTypeId: randomUUID(),
      title: result.title,
      slug: 'toeic-650',
      description: 'TOEIC preparation',
    };
    service.create.mockResolvedValue(result);
    expect(await admin.create(dto, user)).toBe(result);
    expect(service.create).toHaveBeenCalledWith(dto, user.id);
  });
  it('passes only the requested edit to update', async () => {
    const dto = { title: result.title };
    service.update.mockResolvedValue(result);
    expect(await admin.update(id, dto)).toBe(result);
    expect(service.update).toHaveBeenCalledWith(id, dto);
  });
  it('routes publication through updateStatus', async () => {
    const dto = { status: CourseStatus.PUBLISHED };
    service.updateStatus.mockResolvedValue(result);
    expect(await admin.updateStatus(id, dto)).toBe(result);
    expect(service.updateStatus).toHaveBeenCalledWith(id, dto);
    expect(service.update).not.toHaveBeenCalled();
  });
});

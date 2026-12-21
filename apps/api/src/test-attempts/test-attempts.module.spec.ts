import { randomUUID } from 'node:crypto';
import { NotFoundException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { TestAttemptsController } from './test-attempts.controller.js';
import { TestAttemptsModule } from './test-attempts.module.js';
import { TestAttemptsService } from './test-attempts.service.js';

describe('TestAttemptsModule', () => {
  const owner = randomUUID();
  const attempt = {
    id: randomUUID(),
    test_version_id: randomUUID(),
    mode: 'practice',
    status: 'in_progress',
    started_at: new Date(),
    deadline_at: null,
    revision: 1,
  };
  const findUnique = vi.fn(async ({ where }) =>
    where.id === attempt.id && where.user_id === owner ? attempt : null,
  );
  let mod: TestingModule;
  let service: TestAttemptsService;

  beforeAll(async () => {
    mod = await Test.createTestingModule({ imports: [TestAttemptsModule] })
      .overrideProvider(PrismaService)
      .useValue({ attempt: { findUnique } })
      .compile();
    service = mod.get(TestAttemptsService);
  });

  afterAll(async () => {
    await mod.close();
  });

  it('resolves the student controller', () => {
    expect(mod.get(TestAttemptsController)).toBeInstanceOf(
      TestAttemptsController,
    );
  });

  it('loads only attempt metadata for the owner', async () => {
    await expect(service.findOwned(owner, attempt.id)).resolves.toEqual(
      attempt,
    );
    const { select } = findUnique.mock.calls.at(-1)![0];
    expect(Object.keys(select).sort()).toEqual(Object.keys(attempt).sort());
  });

  it('hides attempts belonging to another student', async () => {
    await expect(
      service.findOwned(randomUUID(), attempt.id),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns the same error for an unknown attempt', async () => {
    await expect(service.findOwned(owner, randomUUID())).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

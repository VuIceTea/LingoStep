import { describe, it, expect, vi } from 'vitest';
import { SupportService, studentInput, adminInput } from './support.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
function setup() {
  const tx = {
    supportTicket: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue({ status: 'working' }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    user: { findFirst: vi.fn() },
    supportMessage: { create: vi.fn(), findFirst: vi.fn() },
  };
  const svc = new SupportService({
    ...tx,
    $transaction: (fn: (v: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService);
  return { svc, ...tx };
}
describe('Support', () => {
  it('requires a resolved ticket owned by the rater and a single rating from 1 to 5', async () => {
    const { svc, supportTicket } = setup();
    for (const rating of [0, 2.5, 6])
      expect(
        studentInput.safeParse({ id: 9, action: 'rate', rating }).success,
      ).toBe(false);
    supportTicket.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      svc.student('s', { action: 'rate', id: 9, rating: 4, feedback: 'OK' }),
    ).rejects.toMatchObject({ status: 409 });
    expect(supportTicket.updateMany.mock.calls[0][0].where).toEqual({
      id: 9,
      student_id: 's',
      rating: null,
      status: 'resolved',
    });
  });
  it('performs ownership and internal checks before returning bytes', async () => {
    const { svc, supportMessage } = setup();
    await expect(svc.download(7, 's')).rejects.toMatchObject({ status: 404 });
    expect(supportMessage.findFirst.mock.calls[0][0].where).toEqual({
      id: 7,
      internal: false,
      ticket: { student_id: 's' },
    });
  });
  it('rejects a renamed document before creating a support message', async () => {
    const { svc, supportMessage } = setup();
    await expect(
      svc.student(
        's',
        { action: 'reply', id: 1, body: 'File' },
        {
          originalname: 'bad.pdf',
          mimetype: 'application/pdf',
          buffer: Buffer.from('invalid'),
        },
      ),
    ).rejects.toMatchObject({ status: 400 });
    expect(supportMessage.create).not.toHaveBeenCalled();
  });

  it('filters messages and tickets before returning them to a student', async () => {
    const { svc, supportTicket } = setup();
    await svc.list('student');
    expect(supportTicket.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { student_id: 'student' },
        select: expect.objectContaining({
          messages: expect.objectContaining({ where: { internal: false } }),
        }),
      }),
    );
  });
  it('prevents student impersonation and internal writes', () => {
    expect(
      studentInput.safeParse({
        action: 'reply',
        id: 1,
        body: 'x',
        internal: true,
      }).success,
    ).toBe(false);
    expect(
      studentInput.safeParse({ action: 'note', id: 1, body: 'x' }).success,
    ).toBe(false);
    expect(
      adminInput.safeParse({ action: 'reply', id: 1, revision: 0, body: '  ' })
        .success,
    ).toBe(false);
  });
  it('does not append a reply to a closed or unrelated ticket', async () => {
    const { svc, supportTicket, supportMessage } = setup();
    supportTicket.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      svc.student('s', { action: 'reply', id: 1, body: 'x' }),
    ).rejects.toMatchObject({ status: 404 });
    expect(supportTicket.updateMany.mock.calls[0][0].where).toEqual({
      id: 1,
      student_id: 's',
      status: { not: 'resolved' },
    });
    expect(supportMessage.create).not.toHaveBeenCalled();
  });
  it('rejects invalid assignees and stale updates', async () => {
    const { svc, supportTicket, supportMessage } = setup();
    await expect(
      svc.admin('a', {
        action: 'assign',
        id: 1,
        revision: 0,
        owner: 'inactive',
      }),
    ).rejects.toMatchObject({ status: 400 });
    supportTicket.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      svc.admin('a', { action: 'reply', id: 1, revision: 0, body: 'x' }),
    ).rejects.toMatchObject({ status: 409 });
    expect(supportMessage.create).not.toHaveBeenCalled();
  });
  it('saves notes privately', async () => {
    const { svc, supportMessage } = setup();
    await svc.admin('a', {
      action: 'note',
      id: 1,
      revision: 1,
      body: 'private',
    });
    expect(supportMessage.create.mock.calls[0][0].data.internal).toBe(true);
  });
});

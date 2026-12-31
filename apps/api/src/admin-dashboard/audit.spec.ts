import { expect, it, vi } from 'vitest';
import { of, throwError, lastValueFrom } from 'rxjs';
import { BadRequestException, type ExecutionContext } from '@nestjs/common';
import { AuditInterceptor, snapshot } from './audit.interceptor.js';
import { AuditController } from './audit.controller.js';
import { auditQuery } from './dto/audit.dto.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import ExcelJS from 'exceljs';
it('excludes private fields', () =>
  expect(
    snapshot({
      name: 'A',
      password: 'secret',
      token: 'secret',
      nested: { password: 'secret' },
    }),
  ).toEqual({ name: 'A' }));
it.each([true, false])(
  'tracks voucher mutations success=%s',
  async (success) => {
    const id = 'b3278da0-3392-4729-a855-d603065a3601',
      create = vi.fn(),
      findUnique = vi
        .fn()
        .mockResolvedValueOnce({ code: 'SALE', value: 10 })
        .mockResolvedValue({ code: 'SALE', value: 20 });
    const db = {
      voucher: { findUnique },
      adminAudit: { create },
    } as unknown as PrismaService;
    const req = {
      user: { id, displayName: 'Mai', roles: ['admin'] },
      method: 'POST',
      body: { id },
      get: () => '',
      path: '/api/admin/vouchers',
    };
    const ctx = {
      getType: () => 'http',
      switchToHttp: () => ({
        getRequest: () => req,
        getResponse: () => ({ statusCode: 201 }),
      }),
    } as unknown as ExecutionContext;
    const result = lastValueFrom(
      await new AuditInterceptor(db).intercept(ctx, {
        handle: () =>
          success ? of({ id }) : throwError(() => new BadRequestException()),
      }),
    );
    if (success) await expect(result).resolves.toEqual({ id });
    else await expect(result).rejects.toThrow();
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0][0].data).toMatchObject({
      actorId: id,
      success,
      action: 'Chỉnh sửa',
      status: success ? 201 : 400,
      changes: success
        ? [{ field: 'Mức giảm', before: '10', after: '20' }]
        : [],
    });
  },
);
it('exports filtered changes as a workbook', async () => {
  const findMany = vi
    .fn()
    .mockResolvedValue([
      {
        createdAt: new Date(),
        actor: 'Mai',
        success: true,
        changes: [{ field: 'Tên', before: 'A', after: 'B' }],
      },
    ]);
  const file = await new AuditController({
    adminAudit: { findMany },
  } as unknown as PrismaService).export(
    auditQuery.parse({ result: 'ok', area: 'Khóa học' }),
  );
  const book = new ExcelJS.Workbook();
  await book.xlsx.read(file.getStream());
  expect(book.worksheets[0].getCell('L2').value).toBe('Tên = B');
  expect(findMany.mock.calls[0][0].where).toMatchObject({
    success: true,
    area: 'Khóa học',
  });
});

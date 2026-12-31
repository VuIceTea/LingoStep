import { Controller, Get, Header, Query, StreamableFile } from '@nestjs/common';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { period } from './admin-dashboard.service.js';
import { auditQuery, type AuditQuery } from './dto/audit.dto.js';
import ExcelJS from 'exceljs';
function filters(q: AuditQuery) {
  const { from, until } = period(Number(q.days)),
    search = { contains: q.q, mode: 'insensitive' as const };
  const base = {
    createdAt: { gte: from, lt: until },
    area: q.area,
    actorId: q.actorId,
    ...(q.q
      ? {
          OR: [
            { actor: search },
            { email: search },
            { target: search },
            { resource: search },
          ],
        }
      : {}),
  };
  return {
    base,
    where: {
      ...base,
      action: q.action,
      success: q.result ? q.result === 'ok' : undefined,
    },
  };
}
const orderBy = [{ createdAt: 'desc' as const }, { id: 'desc' as const }];
@Roles(Role.ADMIN)
@Controller('admin/audit')
export class AuditController {
  constructor(private db: PrismaService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@Query({ schema: auditQuery }) q: AuditQuery) {
    const { base, where } = filters(q),
      t = this.db.adminAudit;
    const [rows, total, stats, actors, areas] = await this.db.$transaction([
      t.findMany({ where, orderBy, skip: (q.page - 1) * 7, take: 7 }),
      t.count({ where }),
      t.groupBy({ by: ['action', 'success'], where: base, _count: true }),
      t.findMany({
        distinct: ['actorId'],
        select: { actor: true, actorId: true, email: true },
        orderBy,
      }),
      t.findMany({ distinct: ['area'], select: { area: true } }),
    ]);
    return { rows, total, stats, actors, areas };
  }
  @Get('excel')
  @Header('Cache-Control', 'private, no-store')
  async export(@Query({ schema: auditQuery }) q: AuditQuery) {
    const book = new ExcelJS.Workbook(),
      sheet = book.addWorksheet('Nhật ký');
    sheet.addRow([
      'Thời gian (VN)',
      'Tài khoản',
      'Email',
      'Vai trò',
      'Thao tác',
      'Phân hệ',
      'Đối tượng',
      'Mã',
      'Kết quả',
      'HTTP',
      'Trước thay đổi',
      'Sau thay đổi',
    ]);
    sheet.getRow(1).font = { bold: true };
    sheet.columns.forEach((c) => (c.width = 28));
    const { where } = filters(q);
    let cursor: { id: string } | undefined;
    for (;;) {
      const rows = await this.db.adminAudit.findMany({
        where,
        orderBy,
        take: 500,
        cursor,
        skip: cursor ? 1 : 0,
      });
      for (const r of rows) {
        const changes = r.changes as Record<string, string>[];
        const values = (key: string) =>
          changes.map((c) => c.field + ' = ' + (c[key] || '—')).join('\n');
        sheet.addRow([
          r.createdAt.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }),
          r.actor,
          r.email,
          r.role,
          r.action,
          r.area,
          r.target,
          r.resource,
          r.success ? 'Thành công' : 'Thất bại',
          r.status,
          values('before'),
          values('after'),
        ]);
      }
      if (rows.length < 500) break;
      cursor = { id: rows[rows.length - 1].id };
    }
    return new StreamableFile(Buffer.from(await book.xlsx.writeBuffer()), {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: 'attachment; filename="LingoStep-audit.xlsx"',
    });
  }
}

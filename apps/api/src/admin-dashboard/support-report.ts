import ExcelJS from 'exceljs';
import { StreamableFile } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
const day = 86400000,
  offset = 7 * 3600000;
type Row = {
  finished: Date;
  agent: string | null;
  name: string | null;
  rating: number | null;
  first: number | null;
  duration: number | null;
};
function average(values: (number | null)[]) {
  const nums = values.filter((v) => v !== null);
  return nums.length
    ? Math.round((nums.reduce((s, n) => s + n, 0) * 10) / nums.length) / 10
    : null;
}
function summary(rows: Row[]) {
  return {
    count: rows.length,
    first: average(rows.map((x) => x.first)),
    duration: average(rows.map((x) => x.duration)),
    score: average(rows.map((x) => x.rating)),
  };
}
export function aggregate(rows: Row[], start: Date, days: number) {
  const width = days === 7 ? 1 : 6;
  const points = Array.from({ length: days / width }, (_, i) => {
    const date = (n: number) =>
      new Date(start.getTime() + offset + n * day)
        .toISOString()
        .slice(5, 10)
        .split('-')
        .reverse()
        .join('/');
    return {
      label:
        date(i * width) +
        (width === 1 ? '' : ' – ' + date(i * width + width - 1)),
      count: 0,
    };
  });
  const stars = [0, 0, 0, 0, 0],
    groups = new Map<string | null, Row[]>();
  for (const row of rows) {
    points[
      Math.floor((row.finished.getTime() - start.getTime()) / (width * day))
    ].count++;
    if (row.rating) stars[5 - row.rating]++;
    const list = groups.get(row.agent) ?? [];
    list.push(row);
    groups.set(row.agent, list);
  }
  return {
    total: summary(rows),
    points,
    stars,
    team: Array.from(groups.values(), (list) => ({
      name: list[0].name ?? 'Chưa xác định',
      ...summary(list),
    })).sort((a, b) => b.count - a.count),
  };
}
export async function supportReport(db: PrismaService, days: number) {
  const now = new Date(),
    start = new Date(
      Math.floor((now.getTime() + offset) / day) * day -
        offset -
        (days - 1) * day,
    );
  const rows = await db.$queryRaw<Row[]>`
 SELECT t.resolved_at AS finished,t.resolved_by AS agent,u.display_name AS name,t.rating,
 (extract(epoch FROM (m.reply-m.opened))/60)::float8 AS first,
 (extract(epoch FROM (t.resolved_at-m.opened))/60)::float8 AS duration
 FROM "SupportTicket" t LEFT JOIN users u ON u.id=t.resolved_by
 CROSS JOIN LATERAL (SELECT min(created) AS opened,
 min(created) FILTER (WHERE author_id<>t.student_id AND NOT internal) AS reply
 FROM "SupportMessage" WHERE ticket_id=t.id) m
 WHERE t.status='resolved' AND t.resolved_at BETWEEN ${start} AND ${now}`;
  return aggregate(rows, start, days);
}
export async function workbook(
  data: ReturnType<typeof aggregate>,
  days: number,
) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Hiệu quả hỗ trợ');
  sheet.addRow([
    'Nhân viên',
    'Đã xử lý',
    'Phản hồi đầu (phút)',
    'Xử lý TB (phút)',
    'Hài lòng / 5',
  ]);
  for (const x of [{ name: 'Tổng cộng', ...data.total }, ...data.team])
    sheet.addRow([x.name, x.count, x.first, x.duration, x.score]);
  const dates = book.addWorksheet('Theo thời gian');
  dates.addRow(['Ngày (' + days + ' ngày qua)', 'Đã giải quyết']);
  for (const p of data.points) dates.addRow([p.label, p.count]);
  const ratings = book.addWorksheet('Đánh giá');
  ratings.addRow(['Số sao', 'Lượt đánh giá']);
  data.stars.forEach((n, i) => ratings.addRow([5 - i, n]));
  for (const s of book.worksheets) {
    s.columns.forEach((c) => (c.width = 28));
    s.getRow(1).font = { bold: true, color: { argb: 'FF008468' } };
  }
  return new StreamableFile(Buffer.from(await book.xlsx.writeBuffer()), {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    disposition: 'attachment; filename="lingostep-support-' + days + '.xlsx"',
  });
}

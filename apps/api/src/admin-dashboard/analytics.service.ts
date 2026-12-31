import { Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AnalyticsQuery, Daily, Summary } from './dto/analytics.dto.js';
const date = (d: Date) => d.toISOString().slice(0, 10);
const day = 86400000;
export function calendar(p: AnalyticsQuery['period'], now = new Date()) {
  const today = new Date(now.getTime() + 7 * 3600000);
  today.setUTCHours(0, 0, 0, 0);
  const at = (i: number) =>
    p === '12m'
      ? new Date(
          Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 11 + i, 1),
        )
      : new Date(+today + (1 - Number(p) + i * (p === '30' ? 3 : 1)) * day);
  const n = p === '12m' ? 12 : p === '30' ? 10 : 7;
  return {
    previous: date(at(-n)),
    end: date(today),
    starts: Array.from({ length: n }, (_, i) => date(at(i))),
  };
}
@Injectable()
export class AnalyticsService {
  constructor(private db: PrismaService) {}
  async report({ period, q, source }: AnalyticsQuery) {
    const { previous, end, starts } = calendar(period),
      from = starts[0];
    const stamp = (s: string) => s + 'T00:00:00+07:00';
    const until = new Date(Date.parse(stamp(end)) + day).toISOString();
    const sandbox = source === 'sandbox';
    const [daily, courses] = await this.db.$transaction(
      [
        this.db.$queryRaw<
          Daily[]
        >`WITH bounds AS (SELECT ${stamp(previous)}::timestamptz lo,${until}::timestamptz hi),
events AS (
SELECT enrolled_at t,1 k,0 price FROM enrollments e JOIN courses c ON e.course_id=c.id CROSS JOIN bounds WHERE e.status IN ('active','completed') AND enrolled_at>=lo AND enrolled_at<hi
UNION ALL SELECT t.created_at,4,CASE WHEN t.kind='refund' THEN -t.amount ELSE t.amount END FROM order_transactions t JOIN course_orders o ON o.id=t.order_id CROSS JOIN bounds WHERE (o.method='vnpay_test')=${sandbox} AND t.kind IN ('paid','refund') AND t.created_at>=lo AND t.created_at<hi
UNION ALL SELECT completed_at,2,0 FROM lesson_progress,bounds WHERE status='completed' AND completed_at>=lo AND completed_at<hi
UNION ALL SELECT submitted_at AT TIME ZONE 'UTC',3,0 FROM attempts,bounds WHERE submitted_at>=lo AT TIME ZONE 'UTC' AND submitted_at<hi AT TIME ZONE 'UTC')
SELECT to_char(t AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD') AS day,
(count(*) filter(where k=1))::int enrolled,(count(*) filter(where k=2))::int lessons,(count(*) filter(where k=3))::int tests,sum(price)::float8 revenue FROM events GROUP BY 1`,
        this.db.$queryRaw<
          Summary[]
        >`SELECT c.title,count(e.id)::int enrolled,(count(*) filter(where e.status='completed'))::int completed,(SELECT coalesce(sum(CASE WHEN t.kind='refund' THEN -t.amount ELSE t.amount END),0)::float8 FROM course_orders o JOIN order_transactions t ON t.order_id=o.id WHERE o.course_id=c.id AND (o.method='vnpay_test')=${sandbox} AND t.kind IN ('paid','refund') AND t.created_at>=${stamp(from)}::timestamptz AND t.created_at<${until}::timestamptz) revenue
FROM courses c LEFT JOIN enrollments e ON c.id=e.course_id AND e.status IN ('active','completed') AND e.enrolled_at>=${stamp(from)}::timestamptz AND e.enrolled_at<${until}::timestamptz
GROUP BY c.id ORDER BY enrolled DESC,c.title,c.id`,
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    const sum = (lo: string, hi: string) =>
      daily
        .filter((r) => r.day >= lo && r.day < hi)
        .reduce(
          (s, r) => ({
            lessons: s.lessons + r.lessons,
            tests: s.tests + r.tests,
            enrolled: s.enrolled + r.enrolled,
            revenue: s.revenue + r.revenue,
          }),
          { lessons: 0, tests: 0, enrolled: 0, revenue: 0 },
        );
    return {
      from,
      end,
      current: sum(from, end + 'Z'),
      prior: sum(previous, from),
      series: starts.map((d, i) => ({
        day: d,
        ...sum(d, starts[i + 1] ?? end + 'Z'),
      })),
      courses: courses.filter((c) =>
        c.title.toLowerCase().includes(q.toLowerCase().trim()),
      ),
    };
  }
  async excel(query: AnalyticsQuery) {
    const data = await this.report(query),
      book = new ExcelJS.Workbook();
    const labels = [
      'Ghi danh',
      'Bài học hoàn thành',
      'Lượt nộp bài',
      query.source === 'sandbox' ? 'VNPay Sandbox (₫)' : 'Thực thu (₫)',
    ];
    const values = (r: typeof data.current) => [
      r.enrolled,
      r.lessons,
      r.tests,
      r.revenue,
    ];
    function sheet(
      name: string,
      headers: string[],
      rows: (string | number)[][],
    ) {
      const s = book.addWorksheet(name);
      s.addRows([headers, ...rows]);
      s.columns.forEach((c, i) => (c.width = i ? 27 : 44));
      s.getColumn(headers.length).numFmt = '"₫" #,##0';
      s.getColumn(headers.length).font = { color: { argb: 'FFCA263C' } };
      s.getRow(1).eachCell((c) => {
        c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        c.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF00856A' },
        };
      });
      s.views = [{ state: 'frozen', ySplit: 1 }];
      return s;
    }
    const summary = sheet(
      'Tổng quan',
      ['Kỳ', ...labels],
      [
        [data.from + ' – ' + data.end, ...values(data.current)],
        ['Kỳ trước', ...values(data.prior)],
      ],
    );
    summary.addRow([
      query.source === 'sandbox'
        ? 'VNPay Sandbox · tiền thử nghiệm'
        : 'Giao dịch đã thu trừ hoàn tiền trong kỳ, loại trừ Sandbox.',
    ]);
    sheet(
      'Theo thời gian',
      ['Ngày đầu kỳ', ...labels],
      data.series.map((r) => [r.day, ...values(r)]),
    );
    sheet(
      'Khóa học',
      ['Khóa học', 'Ghi danh', 'Hoàn thành', 'Tỷ lệ hoàn thành', labels[3]],
      data.courses.map((c) => [
        c.title,
        c.enrolled,
        c.completed,
        c.enrolled ? c.completed / c.enrolled : 0,
        c.revenue,
      ]),
    ).getColumn(4).numFmt = '0.0%';
    return Buffer.from(await book.xlsx.writeBuffer());
  }
}

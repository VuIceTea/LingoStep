import type { DatabaseSync } from 'node:sqlite';
import type { PrismaService } from '../prisma/prisma.service.js';
import { z } from 'zod';
export const securityQuery = z.object({
  days: z.enum(['7', '30']).default('7'),
  q: z.string().trim().max(120).default(''),
  date: z
    .string()
    .regex(/^$|^\d{4}-\d\d-\d\d$/)
    .default(''),
  page: z.coerce.number().int().min(1).max(100000).default(1),
});
type Query = z.infer<typeof securityQuery>;
const day = 86400000,
  offset = 7 * 3600000;
export function events39(db: DatabaseSync, query: Query, now: number) {
  const days = Number(query.days),
    start = Math.floor((now + offset) / day) * day - offset - (days - 1) * day;
  const period =
    "at BETWEEN ? AND ? AND title LIKE 'Bảo mật · %' AND title <> 'Bảo mật · Tạm khóa đăng nhập'";
  const series = Array.from({ length: days }, (_, i) => ({
    date: new Date(start + i * day + offset).toISOString().slice(0, 10),
    count: 0,
  }));
  for (const row of db
    .prepare(
      'SELECT CAST((at-?)/86400000 AS INTEGER) AS bucket,count(*) AS n FROM notices WHERE ' +
        period +
        ' GROUP BY bucket',
    )
    .all(start, start, now)) {
    series[Number(row.bucket)].count = Number(row.n);
  }
  const index = series.findIndex((d) => d.date === query.date);
  const from = query.date ? (index < 0 ? now + 1 : start + index * day) : start;
  const to = query.date ? Math.min(now, from + day - 1) : now;
  const filter = period + " AND instr(lower(title||' '||body),lower(?))>0";
  const args = [from, to, query.q];
  const matched = Number(
    db.prepare('SELECT count(*) AS n FROM notices WHERE ' + filter).get(...args)
      ?.n,
  );
  const page = Math.min(query.page, Math.max(1, Math.ceil(matched / 8)));
  const items = db
    .prepare(
      'SELECT id,at,title,body FROM notices WHERE ' +
        filter +
        ' ORDER BY at DESC,id DESC LIMIT 8 OFFSET ?',
    )
    .all(...args, (page - 1) * 8);
  return {
    series,
    alerts: series.reduce((n, d) => n + d.count, 0),
    items,
    matched,
    page,
  };
}
export async function overview39(
  prisma: PrismaService,
  db: DatabaseSync,
  query: Query,
  now = new Date(),
) {
  const temporary = { loginLock: { is: { until: { gt: now } } } };
  const [suspended, temporaryOnly, ips, groups, policy] =
    await prisma.$transaction([
      prisma.user.count({ where: { status: { not: 'active' } } }),
      prisma.user.count({ where: { status: 'active', ...temporary } }),
      prisma.blockedIp.count(),
      prisma.$queryRaw<
        { role: string; total: number; enabled: number }[]
      >`SELECT COALESCE(r.role,'all') AS role, count(DISTINCT u.id)::int AS total,count(DISTINCT m.user_id)::int AS enabled FROM users u LEFT JOIN user_roles r ON r.user_id=u.id LEFT JOIN admin_mfa m ON m.user_id=u.id WHERE u.status='active' GROUP BY GROUPING SETS ((r.role),()) HAVING GROUPING(r.role)=1 OR r.role IS NOT NULL`,
      prisma.securityPolicy.findUniqueOrThrow({
        where: { id: 1 },
        select: { roles: true },
      }),
    ]);
  const adoption = ['all', 'admin', 'teacher', 'student'].map((role) => {
    const { enabled, total } = groups.find((g) => g.role === role) ?? {
      total: 0,
      enabled: 0,
    };
    return { role, enabled, total, required: policy.roles.includes(role) };
  });
  return {
    asOf: now,
    days: Number(query.days),
    suspended,
    temporaryOnly,
    ips,
    adoption,
    ...events39(db, query, now.getTime()),
  };
}

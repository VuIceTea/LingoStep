import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';
import { events39, securityQuery } from './security-overview.js';
const now = Date.parse('2027-01-07T18:00:00Z');
it('uses Vietnam midnight, excludes system alerts and avoids double counting lock notifications', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(
      'CREATE TABLE notices(id INTEGER PRIMARY KEY,at INTEGER,title TEXT,body TEXT)',
    );
    const add = db.prepare('INSERT INTO notices(at,title,body) VALUES(?,?,?)');
    const start = Date.parse('2027-01-01T17:00:00Z');
    for (const t of [start - 1, start, now, now + 1])
      add.run(t, 'Bảo mật · IP mới', 'test');
    add.run(now, 'Cảnh báo · API', 'test');
    add.run(now, 'Bảo mật · Tạm khóa đăng nhập', 'test');
    const stats = events39(db, securityQuery.parse({}), now);
    expect(stats.alerts).toBe(2);
    expect(stats.series[0]).toEqual({ date: '2027-01-02', count: 1 });
    expect(stats.series[6]).toEqual({ date: '2027-01-08', count: 1 });
    expect(events39(db, securityQuery.parse({ days: '30' }), now).alerts).toBe(
      3,
    );
    expect(
      events39(db, securityQuery.parse({ date: '2027-01-02' }), now).matched,
    ).toBe(1);
  } finally {
    db.close();
  }
});
it('paginates filtered notices without changing the chart or total', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(
      'CREATE TABLE notices(id INTEGER PRIMARY KEY,at INTEGER,title TEXT,body TEXT)',
    );
    const read = (q: string) =>
      events39(db, securityQuery.parse({ page: '2', q }), now);
    expect(read('').alerts).toBe(0);
    for (let n = 0; n < 10; n++)
      db.prepare('INSERT INTO notices(at,title,body) VALUES(?,?,?)').run(
        now - n,
        'Bảo mật · IP mới',
        n ? 'Tester' : 'Other',
      );
    expect(read('tester')).toMatchObject({ alerts: 10, matched: 9, page: 2 });
    expect(read('tester').items).toHaveLength(1);
    expect(read('%').matched).toBe(0);
    expect(securityQuery.safeParse({ days: '365' }).success).toBe(false);
  } finally {
    db.close();
  }
});

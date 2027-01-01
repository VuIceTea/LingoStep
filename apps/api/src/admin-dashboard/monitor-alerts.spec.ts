import { it, expect, vi, afterEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { MonitorAlerts, defaults } from './monitor-alerts.js';
import { alertInput } from './dto/monitor.dto.js';
import { reason } from './monitor.service.js';
const me = {
  id: 'admin',
  emailVerified: true,
  email: 'owner@example.test',
  roles: ['admin'],
  displayName: 'Admin',
};
afterEach(() => vi.unstubAllEnvs());
function setup() {
  vi.stubEnv('MAIL_TRANSPORT', 'file');
  vi.stubEnv('NODE_ENV', 'test');
  const db = new DatabaseSync(':memory:');
  db.exec(
    'CREATE TABLE events(id INTEGER PRIMARY KEY,metric TEXT,started INTEGER,ended INTEGER,seen INTEGER,reason TEXT)',
  );
  const send = vi.fn(),
    findFirst = vi.fn().mockResolvedValue(me);
  const a = new MonitorAlerts(
    db,
    { user: { findFirst }, emailTemplate:{findUniqueOrThrow:async()=>({subject:'{tiêu đề}',body:'{nội dung}',label:'Xem'})}, $transaction:async()=>1,mailAttempt:{update:async()=>({})} } as never,
    { send } as never,
  );
  return { db, a, send, findFirst };
}
it('applies threshold changes and rejects unverified subscriptions', () => {
  const { db, a } = setup();
  const limits = { ...defaults, disk: 92 };
  expect(
    alertInput.safeParse({ limits: { ...limits, disk: 101 }, email: false })
      .success,
  ).toBe(false);
  expect(() =>
    a.configure({ ...me, emailVerified: false }, { limits, email: true }),
  ).toThrow();
  a.configure(me, { limits, email: false });
  expect(reason('disk', 90, a.limits())).toBe('');
  expect(reason('disk', 92, a.limits())).toContain('92');
  db.close();
});
it('delivers one opening and recovery per incident with independent unread counts', async () => {
  const { db, a, send } = setup();
  a.configure(me, { limits: defaults, email: true });
  const now = Date.now();
  a.transition('media', 'Offline', now);
  a.transition('media', 'Offline', now + 1);
  a.transition('media', 'Slow', now + 2);
  await a.flush();
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0][0]).toMatchObject({
    to: me.email,
    subject: expect.stringContaining('Cảnh báo'),
  });
  a.read(me.id, 1);
  expect(a.inbox(me.id).unread).toBe(0);
  expect(a.inbox('other').unread).toBe(1);
  a.transition('media', '', now + 3);
  a.transition('media', '', now + 4);
  await a.flush();
  expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.calls[1][0].subject).toContain('phục hồi');
  expect(a.inbox(me.id).unread).toBe(1);
  db.close();
});
it('retries mail and suppresses delivery after revocation', async () => {
  const { a, send, findFirst, db } = setup();
  a.configure(me, { limits: defaults, email: true });
  send.mockRejectedValueOnce(Error());
  a.transition('api', 'Slow', Date.now());
  await a.flush();
  await a.flush();
  expect(send).toHaveBeenCalledTimes(1);
  db.exec('UPDATE deliveries SET due=0');
  await a.flush();
  expect(send).toHaveBeenCalledTimes(2);
  findFirst.mockResolvedValue(null);
  a.transition('api', '', Date.now());
  await a.flush();
  expect(send).toHaveBeenCalledTimes(2);
  db.close();
});

it('delivers security notices to the admin inbox',async()=>{
const {a,db}=setup();a.security('IP mới','test');await a.stop();
expect(a.inbox(me.id).items[0]?.title).toBe('Bảo mật · IP mới');db.close()
});

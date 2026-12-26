import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { Client } from 'pg';
import { NestFactory } from '@nestjs/core';
import { StandardSchemaValidationPipe } from '@nestjs/common';
process.loadEnvFile('.env');
process.env.VITEST = 'true';
process.env.NODE_ENV = 'test';
process.env.PUSH_DELIVERY_ENABLED = 'false';
assert.ok(
  ['localhost', '127.0.0.1'].includes(
    new URL(process.env.DATABASE_URL).hostname,
  ),
);
const { AppModule } = await import('../dist/app.module.js');
const { NotificationLiveService } =
  await import('../dist/notifications/notification-live.service.js');
const db = new Client({ connectionString: process.env.DATABASE_URL });
const origin = 'http://127.0.0.1:3387';
const app = await NestFactory.create(AppModule, {
  logger: ['error', 'warn'],
  abortOnError: false,
});
app.setGlobalPrefix('api/v1');
app.useGlobalPipes(new StandardSchemaValidationPipe());
app.get(NotificationLiveService).attach(app.getHttpServer(), [origin]);
const users = [],
  sockets = [];
await db.connect();
try {
  await app.listen(0, '127.0.0.1');
  const base = (await app.getUrl()) + '/api/v1';
  async function post(path, body, accessToken) {
    const r = await fetch(base + '/' + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: 'Bearer ' + accessToken } : {}),
      },
      body: JSON.stringify(body),
    });
    assert.ok(r.ok, path + ' ' + r.status);
    return r.json();
  }
  async function user() {
    const email = randomUUID() + '@example.invalid',
      password = randomUUID() + 'Test1!';
    const { id } = await post('auth/register', {
      email,
      password,
      displayName: 'Live Test',
    });
    users.push(id);
    return { id, ...(await post('auth/login', { email, password })) };
  }
  const a = await user(),
    b = await user();
  async function connect(account) {
    const { ticket } = await post(
      'notifications/live-ticket',
      {},
      account.accessToken,
    );
    const ws = new WebSocket(
      base.replace('http:', 'ws:') + '/notifications/live',
      { origin },
    );
    sockets.push(ws);
    await once(ws, 'open');
    const messages = [];
    ws.on('message', (raw) => messages.push(raw.toString()));
    ws.send(ticket);
    await once(ws, 'message', { signal: AbortSignal.timeout(5000) });
    assert.equal(messages[0], 'ready');
    return { messages, ticket };
  }
  const first = await connect(a),
    second = await connect(a),
    other = await connect(b);
  const replay = new WebSocket(
    base.replace('http:', 'ws:') + '/notifications/live',
    { origin },
  );
  sockets.push(replay);
  replay.on('open', () => replay.send(first.ticket));
  assert.equal(
    (await once(replay, 'close', { signal: AbortSignal.timeout(5000) }))[0],
    1008,
  );
  await delay(200);
  for (const x of [first, second, other]) x.messages.length = 0;
  const insert = () =>
    db.query(
      "INSERT INTO notifications (id,user_id,type,day_key,title,body,data,push_enqueued_at) VALUES(gen_random_uuid(),$1,'flashcards_due',gen_random_uuid()::text,'Realtime test','Live test','{}',now())",
      [a.id],
    );
  await db.query('BEGIN');
  await insert();
  await db.query('ROLLBACK');
  await delay(150);
  assert.equal(first.messages.length, 0);
  await insert();
  await db.query('UPDATE notifications SET read_at=now() WHERE user_id=$1', [
    a.id,
  ]);
  for (let i = 0; i < 50 && second.messages.length < 2; i++) await delay(50);
  assert.deepEqual(first.messages, ['changed', 'changed']);
  assert.deepEqual(second.messages, ['changed', 'changed']);
  assert.deepEqual(other.messages, []);
  console.log(
    'PASS: account isolation, multiple tabs, read, insert, rollback, one-time ticket',
  );
  // browser
} finally {
  for (const ws of sockets) ws.terminate();
  await db.query('ROLLBACK');
  await db.query('BEGIN');
  await db.query(
    'DELETE FROM refresh_tokens WHERE session_id IN (SELECT id FROM sessions WHERE user_id=ANY($1::uuid[]))',
    [users],
  );
  for (const table of ['sessions', 'notifications', 'user_roles'])
    await db.query('DELETE FROM ' + table + ' WHERE user_id=ANY($1::uuid[])', [
      users,
    ]);
  await db.query(
    "DELETE FROM users WHERE id=ANY($1::uuid[]) AND email LIKE '%@example.invalid'",
    [users],
  );
  await db.query('COMMIT');
  await db.end();
  await app.close();
}

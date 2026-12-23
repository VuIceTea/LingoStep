import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

export async function runHttpSecuritySmoke(databaseUrl) {
  const server = createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  const child = spawn(process.execPath, [fileURLToPath(new URL('../dist/main.js', import.meta.url))], {
    env: { ...process.env, DATABASE_URL: databaseUrl, NODE_ENV: 'production', PORT: String(port),
      JWT_SECRET: randomBytes(32).toString('hex'), WEB_ALLOWED_ORIGINS: 'http://localhost:3001',
      SWAGGER_ENABLED: 'false', CREDENTIAL_CHAIN_ENABLED: 'false', PUSH_DELIVERY_ENABLED: 'false', MEDIA_ENABLED: 'false' },
    stdio: 'ignore',
  });
  const base = 'http://127.0.0.1:' + port + '/api/v1';
  try {
    let ready = false;
    for (let i = 0; i < 150; i++) {
      if (child.exitCode !== null) throw new Error('API exited during startup');
      try { if ((await fetch(base)).ok) { ready = true; break; } } catch {}
      await delay(200);
    }
    if (!ready) throw new Error('API did not start');
    const request = (path, options = {}) => fetch(base + path, options);
    const json = body => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const allowed = await request('', { headers: { origin: 'http://localhost:3001' } });
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'http://localhost:3001');
    assert.equal(allowed.headers.get('x-content-type-options'), 'nosniff');
    const blocked = await request('', { headers: { origin: 'https://untrusted.example' } });
    assert.equal(blocked.headers.get('access-control-allow-origin'), null);
    assert.equal((await request('/me')).status, 401);
    const email = randomUUID() + '@example.invalid', password = 'DemoPass123!';
    assert.equal((await request('/auth/register', json({ email, password, displayName: 'Smoke Student' }))).status, 201);
    const login = await request('/auth/login', json({ email, password }));
    assert.equal(login.status, 200);
    const { accessToken, refreshToken } = await login.json();
    const headers = { authorization: 'Bearer ' + accessToken };
    assert.equal((await request('/me', { headers })).status, 200);
    assert.equal((await request('/admin/exam-types', { headers })).status, 403);
    const refreshed = await request('/auth/refresh', json({ refreshToken }));
    assert.equal(refreshed.status, 200);
    const rotated = await refreshed.json();
    assert.equal((await request('/auth/logout', json({ refreshToken: rotated.refreshToken }))).status, 204);
    assert.equal((await request('/me', { headers })).status, 401);
    assert.equal((await request('/me', { headers: { authorization: 'Bearer ' + rotated.accessToken } })).status, 401);
    const secondLogin = await request('/auth/login', json({ email, password }));
    assert.equal(secondLogin.status, 200);
    const second = await secondLogin.json();
    const secondHeaders = { authorization: 'Bearer ' + second.accessToken };
    assert.equal((await request('/auth/logout-all', { method: 'POST', headers: secondHeaders })).status, 204);
    assert.equal((await request('/me', { headers: secondHeaders })).status, 401);
    let limited = false;
    for (let i = 0; i < 12; i++) {
      const response = await request('/auth/login', json({}));
      if (response.status === 429) { limited = true; break; }
      assert.equal(response.status, 400);
    }
    assert.equal(limited, true);
    console.log('PASS: HTTP startup, CORS, security headers, authentication, roles and rate limit');
  } finally {
    if (child.exitCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
  }
}

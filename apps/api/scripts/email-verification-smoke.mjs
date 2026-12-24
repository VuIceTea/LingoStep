import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';

export async function runEmailSmoke(databaseUrl) {
  const directory = await mkdtemp(join(tmpdir(), 'lingostep-email-'));
  let child;
  try {
    const server = createServer();
    await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    await new Promise(resolve => server.close(resolve));
    child = spawn(process.execPath, ['dist/main.js'], {
      env: { ...process.env, NODE_ENV: 'development', DATABASE_URL: databaseUrl, PORT: String(port),
        JWT_SECRET: randomBytes(48).toString('hex'), SWAGGER_ENABLED: 'false',
        PUSH_DELIVERY_ENABLED: 'false', MEDIA_ENABLED: 'false',
        MAIL_TRANSPORT: 'file', MAIL_DIRECTORY: directory,
        WEB_EMAIL_VERIFY_URL: 'http://localhost:3001/settings/verify-email',
        CREDENTIAL_CHAIN_ENABLED: 'false' }, stdio: 'ignore',
    });
    const base = 'http://127.0.0.1:' + port + '/api/v1';
    async function call(path, method = 'GET', body, access) {
      const response = await fetch(base + path, { method, headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(access ? { Authorization: 'Bearer ' + access } : {}),
      }, ...(body ? { body: JSON.stringify(body) } : {}) });
      return { status: response.status, data: await response.json() };
    }
    let ready = false;
    for (let i = 0; i < 100; i++) {
      if (child.exitCode !== null) throw new Error('Email smoke API exited');
      try { await fetch(base + '/'); ready = true; break; } catch { await delay(200); }
    }
    assert.ok(ready, 'API startup timed out');
    const email = randomUUID() + '@example.invalid';
    const password = 'StrongPassword123!';
    const registered = await call('/auth/register', 'POST', { email, password, displayName: 'Email Smoke' });
    assert.ok([200, 201].includes(registered.status), 'Register failed: ' + registered.status);
    const login = await call('/auth/login', 'POST', { email, password });
    assert.equal(login.status, 200);
    const access = login.data.accessToken ?? login.data.access_token;
    assert.ok(access, 'Access token missing');
    const before = await call('/me', 'GET', undefined, access);
    assert.equal(before.status, 200);
    const sent = await call('/me/email-verification', 'POST', undefined, access);
    assert.equal(sent.status, 200);
    assert.equal(sent.data.status, 'verification_sent');
    assert.equal((await call('/me/email-verification', 'POST', undefined, access)).status, 429);
    const files = await readdir(directory);
    assert.equal(files.length, 1);
    const raw = await readFile(join(directory, files[0]), 'utf8');
    const decoded = raw.replace(/=\r?\n/g, '').replace(/=([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    const token = decoded.match(/#token=([A-Za-z0-9_-]{43})/)?.[1];
    assert.ok(token, 'Verification token missing in email');
    assert.equal((await call('/auth/verify-email', 'POST', { token })).status, 200);
    assert.equal((await call('/auth/verify-email', 'POST', { token })).status, 400);
    const after = await call('/me', 'GET', undefined, access);
    assert.equal(after.status, 200);
    assert.ok(after.data.emailVerifiedAt ?? after.data.email_verified_at ?? after.data.emailVerified, 'Verified flag missing');
    assert.equal((await call('/me/email-verification', 'POST', undefined, access)).data.status, 'already_verified');
    console.log('PASS: email delivery, cooldown, verification and single use');
  } finally {
    if (child && child.exitCode === null) {
      await new Promise(resolve => { child.once('exit', resolve); child.kill(); });
    }
    await rm(directory, { recursive: true, force: true });
  }
}

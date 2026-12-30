import { runEmailSmoke } from './email-verification-smoke.mjs';
import { runHttpSecuritySmoke } from './http-security-smoke.mjs';
import 'dotenv/config';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from 'pg';
import { bytesToHex } from 'viem';
import { anvilBinary, deployRegistry, localAccount, localClients, localMnemonic } from './chain-tools.mjs';

const require = createRequire(import.meta.url);
const url = new URL(process.env.DATABASE_URL);
if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    url.pathname !== '/lingostep') throw new Error('Smoke requires local lingostep PostgreSQL');
const name = 'lingostep_smoke_' + randomUUID().replaceAll('-', '');
const adminDb = new Client({ connectionString: url.toString() });
let created = false, child, prisma;
try {
  await adminDb.connect();
  await adminDb.query('CREATE DATABASE "' + name + '"');
  created = true;
  url.pathname = '/' + name;
  const migration = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy', '--config', 'prisma7.config.ts'], {
    cwd: new URL('..', import.meta.url), env: { ...process.env, DATABASE_URL: url.toString() }, encoding: 'utf8',
  });
  if (migration.status !== 0) throw new Error('Smoke database migration failed: ' + migration.stderr);
  if (process.argv.includes('--http-only')) {
    await runHttpSecuritySmoke(url.toString());
  } else if (process.argv.includes('--email-only')) {
    await runEmailSmoke(url.toString());
  } else {
  const server = createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  child = spawn(anvilBinary(), ['--host', '127.0.0.1', '--port', String(port), '--chain-id', '31337', '--mnemonic', localMnemonic, '--silent'], { stdio: 'ignore' });
  let clients;
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error('Anvil exited before startup');
    try { clients = await localClients(port); break; } catch { await delay(200); }
  }
  if (!clients) throw new Error('Anvil did not start');
  const { address } = await deployRegistry(clients);
  const signingKey = generateKeyPairSync('ed25519').privateKey.export({ format: 'der', type: 'pkcs8' });
  Object.assign(process.env, {
    DATABASE_URL: url.toString(), CREDENTIAL_CHAIN_ENABLED: 'true',
    CREDENTIAL_CHAIN_RPC_URL: clients.rpc, CREDENTIAL_CHAIN_ID: '31337',
    CREDENTIAL_CHAIN_CONTRACT_ADDRESS: address,
    CREDENTIAL_CHAIN_PRIVATE_KEY: bytesToHex(localAccount().getHdKey().privateKey),
    CREDENTIAL_CHAIN_CONFIRMATIONS: '1', CREDENTIAL_SIGNING_PRIVATE_KEY: signingKey.toString('base64'),
    CREDENTIAL_TRUSTED_PUBLIC_KEYS: '',
  });
  const [{ PrismaService }, { CredentialsService }, { CredentialAnchorService }] = await Promise.all([
    import('../src/prisma/prisma.service.ts'), import('../src/credentials/credentials.service.ts'),
    import('../src/credentials/credential-anchor.service.ts'),
  ]);
  prisma = new PrismaService();
  await prisma.$connect();
  const suffix = randomUUID();
  const admin = await prisma.user.create({ data: { email: 'admin-' + suffix + '@example.invalid', password_hash: 'unused', display_name: 'Smoke Admin', status: 'active' } });
  const student = await prisma.user.create({ data: { email: 'student-' + suffix + '@example.invalid', password_hash: 'unused', display_name: 'Smoke Student', status: 'active' } });
  const exam = await prisma.examType.create({ data: { code: suffix, name: 'Smoke', status: 'active' } });
  const course = await prisma.course.create({ data: { exam_type_id: exam.id, owner_id: admin.id, slug: suffix, title: 'Smoke course', description: 'Local test', status: 'published' } });
  const lesson = await prisma.lesson.create({ data: { course_id: course.id, position: 1, title: 'Smoke lesson', content_md: 'Test', is_required: true } });
  const enrollment = await prisma.enrollment.create({ data: { user_id: student.id, course_id: course.id, status: 'active', completed_at: null } });
  const { AdminCredentialsService } = await import('../src/credentials/admin-credentials.service.ts');
  const credentials = new CredentialsService(prisma);
  const registry = new AdminCredentialsService(prisma, credentials);
  assert.equal((await registry.eligible()).length, 0);
  await prisma.lessonProgress.create({ data: { enrollment_id: enrollment.id, course_id: course.id, lesson_id: lesson.id, status: 'completed' } });
  assert.equal((await registry.eligible())[0].id, enrollment.id);
  const certificate = await registry.issue(enrollment.id);
  assert.equal(certificate.signature, true);
  assert.equal((await registry.eligible()).length, 0);
  assert.equal((await registry.list({ page: 1, chain: 'pending', search: 'student' })).total, 1);
  const worker = new CredentialAnchorService(prisma);
  const issued = await credentials.issue(student.id, enrollment.id);
  assert.equal(issued.id, certificate.id);
  assert.equal(issued.status, 'pending_anchor');
  assert.equal((await credentials.verify(issued.public_code)).valid, false);
  async function processJob(action) {
    assert.equal(await worker.processOne(), true);
    const job = await prisma.credentialJob.findUniqueOrThrow({ where: { credential_id_action: { credential_id: issued.id, action } } });
    assert.equal(job.status, 'submitted', 'Transaction was not submitted');
    const receipt = await clients.publicClient.waitForTransactionReceipt({ hash: job.tx_hash });
    assert.equal(receipt.status, 'success');
    await prisma.credentialJob.update({ where: { id: job.id }, data: { next_retry_at: null } });
    assert.equal(await worker.processOne(), true);
    assert.equal((await prisma.credentialJob.findUniqueOrThrow({ where: { id: job.id } })).status, 'confirmed');
  }
  await processJob('anchor');
  assert.equal((await credentials.verify(issued.public_code)).valid, true);
  assert.equal((await registry.lookup(issued.public_code)).valid, true);
  assert.equal((await registry.list({ page: 1, course: course.id, chain: 'anchored' })).total, 1);
  await credentials.revoke(issued.id, admin.id, 'Local smoke test revocation');
  assert.equal((await credentials.verify(issued.public_code)).valid, false);
  assert.equal((await registry.lookup(issued.public_code)).valid, false);
  assert.equal((await registry.detail(issued.id)).chain, 'revoking');
  await processJob('revoke');
  assert.equal((await registry.lookup(issued.public_code)).live, 'revoked');
  assert.equal((await registry.list({ page: 1, chain: 'revoked' })).total, 1);
  const verified = await credentials.verify(issued.public_code);
  assert.equal(verified.chain_status, 'revoked');
  assert.equal(verified.valid, false);
  console.log('PASS: deploy, issue, anchor, verify, revoke and on-chain verification');
  }
} finally {
  if (prisma) await prisma.$disconnect();
  if (child && child.exitCode === null) child.kill();
  if (created) await adminDb.query('DROP DATABASE "' + name + '"');
  await adminDb.end();
}

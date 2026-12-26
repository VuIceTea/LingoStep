import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import { CredentialsService } from './credentials.service.js';
import { verifyCredential } from './credential-signing.js';
import { verifyCredentialOnChain } from './credential-chain.js';

vi.mock('./credential-signing.js', () => ({ signCredential: vi.fn(), verifyCredential: vi.fn() }));
vi.mock('./credential-chain.js', () => ({ verifyCredentialOnChain: vi.fn() }));

const row = { id: 'credential', status: 'anchored', revoked_at: null, chain_id: 31337n,
  contract_address: '0x123', signed_payload: Buffer.from('signed'), content_hash: Buffer.alloc(32),
  signing_key_id: 'key', public_code: 'code' };
function setup() {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([]),
    credential: {
      findMany: vi.fn(),
      findUnique: vi.fn().mockResolvedValue(row),
      findUniqueOrThrow: vi.fn().mockResolvedValue({ id: row.id, status: 'revoked' }),
      update: vi.fn().mockResolvedValue({ id: row.id, status: 'revoked' }),
    },
    credentialJob: { updateMany: vi.fn(), upsert: vi.fn() },
  };
  const prisma = { ...tx, $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)) };
  return { tx, service: new CredentialsService(prisma as unknown as PrismaService) };
}
beforeEach(() => vi.resetAllMocks());
describe('credential verification and revocation', () => {
  it('requires both a valid signature and an anchored chain state', async () => {
    const { service } = setup();
    vi.mocked(verifyCredential).mockReturnValue({ credentialId: row.id, publicCode: 'code',
      version: 1, courseId: 'course', courseTitle: 'Course', recipientName: 'Student',
      qualifyingAttemptId: null, issuedAt: '2026-12-23T00:00:00.000Z' });
    vi.mocked(verifyCredentialOnChain).mockResolvedValueOnce('unavailable').mockResolvedValueOnce('anchored');
    expect(await service.verify('code')).toMatchObject({ signature_valid: true, valid: false, chain_status: 'unavailable' });
    expect(await service.verify('code')).toMatchObject({ valid: true, chain_status: 'anchored' });
  });
  it('does not query the chain for an invalid signature', async () => {
    const { service } = setup();
    vi.mocked(verifyCredential).mockReturnValue(null);
    expect(await service.verify('code')).toMatchObject({ valid: false, signature_valid: false });
    expect(verifyCredentialOnChain).not.toHaveBeenCalled();
  });
  it('revokes locally and queues chain revocation with an audit trail', async () => {
    const { service, tx } = setup();
    await service.revoke(row.id, 'admin', 'Incorrect completion record');
    expect(tx.credential.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'revoked', revoked_by_id: 'admin', revocation_reason: 'Incorrect completion record' }),
    }));
    expect(tx.credentialJob.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ action: 'revoke', status: 'pending' }),
    }));
  });
  it('is idempotent and rejects missing or unsupported credentials', async () => {
    const { service, tx } = setup();
    tx.credential.findUnique.mockResolvedValueOnce({ ...row, status: 'revoked' });
    await service.revoke(row.id, 'admin', 'Duplicate request');
    expect(tx.credential.update).not.toHaveBeenCalled();
    tx.credential.findUnique.mockResolvedValueOnce(null);
    await expect(service.revoke(row.id, 'admin', 'Missing credential')).rejects.toThrow(NotFoundException);
    tx.credential.findUnique.mockResolvedValueOnce({ ...row, status: 'unknown' });
    await expect(service.revoke(row.id, 'admin', 'Invalid state')).rejects.toThrow(ConflictException);
  });
});

it.each([true, false])('lists only signed details bound to the enrollment (match %s)', async match => {
  const { service, tx } = setup();
  tx.credential.findMany.mockResolvedValue([{ ...row, enrollment: {
    course_id: 'course', course: { exam_type: { name: 'IELTS', code: 'IELTS' } },
  } }]);
  vi.mocked(verifyCredential).mockReturnValue({
    version: 1, qualifyingAttemptId:null, credentialId: row.id, publicCode: row.public_code, courseId: match ? 'course' : 'other',
    courseTitle: 'Reading', recipientName: 'Minh', issuedAt: new Date().toISOString(),
  });
  const [item] = await service.mine('student');
  expect(tx.credential.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { enrollment: { user_id: 'student' } } }));
  expect(item).toMatchObject({ signature_valid: match, course_title: match ? 'Reading' : null,
    recipient_name: match ? 'Minh' : null, chain_id: '31337' });
  expect(item).not.toHaveProperty('signed_payload');
  expect(item).not.toHaveProperty('enrollment');
});

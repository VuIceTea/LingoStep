import { Injectable, Logger } from '@nestjs/common';
import { TransactionReceiptNotFoundError, type Hex } from 'viem';
import { PrismaService } from '../prisma/prisma.service.js';
import { createCredentialChain, credentialChainEnabled } from './credential-chain.js';

@Injectable()
export class CredentialAnchorService {
  private readonly logger = new Logger(CredentialAnchorService.name);
  constructor(private readonly prisma: PrismaService) {}

  // A short database lock serializes claims across API instances. The lease
  // allows another worker to recover a job if this process stops.
  private async claim() {
    return this.prisma.$transaction(async tx => {
      const [lock] = await tx.$queryRaw<{ locked: boolean }[]>`SELECT pg_try_advisory_xact_lock(72419022::bigint) AS locked`;
      if (!lock?.locked) return null;
      const now = new Date();
      if (await tx.credentialJob.findFirst({ where: {
        action: { in: ['anchor', 'revoke'] }, status: 'processing', next_retry_at: { gt: now },
      }, select: { id: true } })) return null;
      const job = await tx.credentialJob.findFirst({
        where: { status: { in: ['pending', 'submitted', 'processing'] },
          OR: [{ action: 'anchor', credential: { status: 'pending_anchor' } },
            { action: 'revoke', credential: { status: 'revoked' } }],
          AND: [{ OR: [{ next_retry_at: null }, { next_retry_at: { lte: now } }] }] },
        orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
        select: { id: true },
      });
      if (!job) return null;
      return tx.credentialJob.update({ where: { id: job.id },
        data: { status: 'processing', next_retry_at: new Date(now.getTime() + 120000) },
        include: { credential: true },
      });
    });
  }

  async processOne() {
    if (!credentialChainEnabled()) return false;
    const job = await this.claim();
    if (!job) return false;
    const lease = { id: job.id, status: 'processing', next_retry_at: job.next_retry_at };
    try {
      const chain = createCredentialChain();
      await chain.assertChain();
      const chainId = BigInt(chain.chainId);
      const address = chain.address.toLowerCase();
      const credential = job.credential;
      if ((credential.chain_id !== null && credential.chain_id !== chainId) ||
          (credential.contract_address !== null && credential.contract_address.toLowerCase() !== address))
        throw new Error('chain_configuration_changed');
      const hash = ('0x' + Buffer.from(credential.content_hash).toString('hex')) as Hex;
      if (hash.length !== 66) throw new Error('invalid_content_hash');

      const action = job.action === 'revoke' ? 'revoke' : 'anchor';
      if (!job.tx_hash) {
        // Persist the destination before broadcasting so retries cannot switch chains.
        if (action === 'anchor') {
          const pinned = await this.prisma.credential.updateMany({
            where: { id: credential.id, status: 'pending_anchor' },
            data: { chain_id: chainId, contract_address: address },
          });
          if (!pinned.count) throw new Error('credential_not_pending');
        }
        const txHash = await chain.send(action, hash);
        await this.prisma.credentialJob.updateMany({ where: lease, data: {
          tx_hash: txHash, status: 'submitted', next_retry_at: new Date(Date.now() + 15000),
          last_error: null,
        } });
        return true;
      }

      let confirmed = false;
      try { confirmed = await chain.confirmed(job.tx_hash as Hex, hash, action); }
      catch (error) {
        if (!(error instanceof TransactionReceiptNotFoundError)) throw error;
      }
      if (!confirmed) {
        await this.prisma.credentialJob.updateMany({ where: lease, data: {
          status: 'submitted', next_retry_at: new Date(Date.now() + 15000),
        } });
        return true;
      }
      await this.prisma.$transaction(async tx => {
        const owned = await tx.credentialJob.updateMany({ where: lease, data: {
          status: 'confirmed', confirmed_at: new Date(), next_retry_at: null, last_error: null,
        } });
        if (!owned.count) return;
        if (action === 'anchor') await tx.credential.updateMany({ where: { id: credential.id, status: 'pending_anchor' },
          data: { status: 'anchored', updated_at: new Date() } });
      });
    } catch (error) {
      const code = error instanceof Error && ['chain_mismatch', 'chain_configuration_changed',
        'invalid_content_hash', 'credential_not_pending', 'transaction_reverted'].includes(error.message)
        ? error.message : 'chain_request_failed';
      const terminal = ['chain_configuration_changed', 'invalid_content_hash', 'credential_not_pending',
        'transaction_reverted'].includes(code);
      const retries = job.retry_count + 1;
      await this.prisma.credentialJob.updateMany({ where: lease, data: {
        status: terminal ? 'failed' : job.tx_hash ? 'submitted' : 'pending',
        retry_count: retries, last_error: code,
        next_retry_at: terminal ? null : new Date(Date.now() + Math.min(3600000, 15000 * 2 ** Math.min(retries, 8))),
      } });
      this.logger.warn('Credential anchor: ' + code);
    }
    return true;
  }
}

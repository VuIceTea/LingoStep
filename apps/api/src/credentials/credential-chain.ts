import { createPublicClient, createWalletClient, http, isAddress, type Address, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { z } from 'zod';

export const registryAbi = [
  { type: 'function', name: 'anchor', stateMutability: 'nonpayable',
    inputs: [{ name: 'contentHash', type: 'bytes32' }], outputs: [] },
  { type: 'function', name: 'revoke', stateMutability: 'nonpayable',
    inputs: [{ name: 'contentHash', type: 'bytes32' }], outputs: [] },
  { type: 'function', name: 'isAnchored', stateMutability: 'view',
    inputs: [{ name: '', type: 'bytes32' }], outputs: [{ name: '', type: 'bool' }] },
  { type: 'function', name: 'isRevoked', stateMutability: 'view',
    inputs: [{ name: '', type: 'bytes32' }], outputs: [{ name: '', type: 'bool' }] },
] as const;

const configSchema = z.object({
  rpc: z.url().refine(s => s.startsWith('http://') || s.startsWith('https://')),
  chainId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  address: z.string().refine(s => isAddress(s)),
  confirmations: z.coerce.number().int().min(1).max(100).default(1),
});

export function credentialChainEnabled() {
  return process.env.CREDENTIAL_CHAIN_ENABLED === 'true';
}

export function createCredentialChain() {
  const parsed = configSchema.safeParse({
    rpc: process.env.CREDENTIAL_CHAIN_RPC_URL,
    chainId: process.env.CREDENTIAL_CHAIN_ID,
    address: process.env.CREDENTIAL_CHAIN_CONTRACT_ADDRESS,
    confirmations: process.env.CREDENTIAL_CHAIN_CONFIRMATIONS || undefined,
  });
  if (!parsed.success) throw new Error('Invalid credential chain configuration');
  const config = parsed.data;
  const chain = {
    id: config.chainId, name: 'Configured credential chain',
    nativeCurrency: { name: 'Native', symbol: 'ETH', decimals: 18 },
    rpcUrls: { default: { http: [config.rpc] } },
  } as const;
  const transport = http(config.rpc, { timeout: 10000, retryCount: 1 });
  const publicClient = createPublicClient({ chain, transport });
  const address = config.address as Address;
  async function assertChain() {
    if (await publicClient.getChainId() !== config.chainId) throw new Error('chain_mismatch');
  }
  return {
    chainId: config.chainId, address, assertChain,
    async send(action: 'anchor' | 'revoke', hash: Hex) {
      const key = process.env.CREDENTIAL_CHAIN_PRIVATE_KEY;
      if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key)) throw new Error('Invalid signer configuration');
      const account = privateKeyToAccount(key as Hex);
      const wallet = createWalletClient({ chain, transport, account });
      const { request } = await publicClient.simulateContract({
        address, abi: registryAbi, functionName: action, args: [hash], account,
      });
      return wallet.writeContract(request);
    },
    async state(hash: Hex, blockNumber?: bigint) {
      const [anchored, revoked] = await Promise.all([
        publicClient.readContract({ address, abi: registryAbi, functionName: 'isAnchored', args: [hash], blockNumber }),
        publicClient.readContract({ address, abi: registryAbi, functionName: 'isRevoked', args: [hash], blockNumber }),
      ]);
      return revoked ? 'revoked' : anchored ? 'anchored' : 'pending';
    },
    async confirmed(txHash: Hex, hash: Hex, action: 'anchor' | 'revoke') {
      const receipt = await publicClient.getTransactionReceipt({ hash: txHash });
      if (receipt.status !== 'success') throw new Error('transaction_reverted');
      const block = await publicClient.getBlockNumber({ cacheTime: 0 });
      if (block < receipt.blockNumber + BigInt(config.confirmations - 1)) return false;
      const [anchored, revoked] = await Promise.all([
        publicClient.readContract({ address, abi: registryAbi, functionName: 'isAnchored', args: [hash], blockNumber: receipt.blockNumber }),
        publicClient.readContract({ address, abi: registryAbi, functionName: 'isRevoked', args: [hash], blockNumber: receipt.blockNumber }),
      ]);
      return action === 'revoke' ? revoked : anchored && !revoked;
    },
  };
}

export async function verifyCredentialOnChain(chainId: bigint | null, contract: string | null, hash: Uint8Array) {
  if (chainId === null || !contract) return 'pending' as const;
  if (!credentialChainEnabled()) return 'unavailable' as const;
  try {
    const chain = createCredentialChain();
    if (BigInt(chain.chainId) !== chainId || chain.address.toLowerCase() !== contract.toLowerCase())
      return 'unavailable' as const;
    if (hash.length !== 32) return 'unavailable' as const;
    await chain.assertChain();
    return await chain.state(('0x' + Buffer.from(hash).toString('hex')) as Hex);
  } catch { return 'unavailable' as const; }
}

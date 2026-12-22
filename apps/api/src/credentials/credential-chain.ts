import { createPublicClient, createWalletClient, http, isAddress, type Address, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { z } from 'zod';

export const registryAbi = [
  { type: 'function', name: 'anchor', stateMutability: 'nonpayable',
    inputs: [{ name: 'contentHash', type: 'bytes32' }], outputs: [] },
  { type: 'function', name: 'isAnchored', stateMutability: 'view',
    inputs: [{ name: '', type: 'bytes32' }], outputs: [{ name: '', type: 'bool' }] },
] as const;

const configSchema = z.object({
  rpc: z.url().refine(s => s.startsWith('http://') || s.startsWith('https://')),
  chainId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  address: z.string().refine(s => isAddress(s)),
  privateKey: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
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
    privateKey: process.env.CREDENTIAL_CHAIN_PRIVATE_KEY,
    confirmations: process.env.CREDENTIAL_CHAIN_CONFIRMATIONS || undefined,
  });
  if (!parsed.success) throw new Error('Invalid credential chain configuration');
  const config = parsed.data;
  const account = privateKeyToAccount(config.privateKey as Hex);
  const chain = {
    id: config.chainId, name: 'Configured credential chain',
    nativeCurrency: { name: 'Native', symbol: 'ETH', decimals: 18 },
    rpcUrls: { default: { http: [config.rpc] } },
  } as const;
  const transport = http(config.rpc, { timeout: 10000, retryCount: 1 });
  const publicClient = createPublicClient({ chain, transport });
  const wallet = createWalletClient({ chain, transport, account });
  const address = config.address as Address;
  return {
    chainId: config.chainId, address,
    async assertChain() {
      if (await publicClient.getChainId() !== config.chainId) throw new Error('chain_mismatch');
    },
    async send(hash: Hex) {
      const { request } = await publicClient.simulateContract({
        address, abi: registryAbi, functionName: 'anchor', args: [hash], account,
      });
      return wallet.writeContract(request);
    },
    async confirmed(txHash: Hex, hash: Hex) {
      const receipt = await publicClient.getTransactionReceipt({ hash: txHash });
      if (receipt.status !== 'success') throw new Error('transaction_reverted');
      const block = await publicClient.getBlockNumber({ cacheTime: 0 });
      if (block < receipt.blockNumber + BigInt(config.confirmations - 1)) return false;
      return publicClient.readContract({
        address, abi: registryAbi, functionName: 'isAnchored', args: [hash],
        blockNumber: receipt.blockNumber,
      });
    },
  };
}

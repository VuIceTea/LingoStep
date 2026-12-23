import { readFileSync, writeFileSync } from 'node:fs';
import { parse } from 'dotenv';
import { bytesToHex } from 'viem';
import { deployRegistry, localAccount, localClients } from './chain-tools.mjs';

if (process.env.NODE_ENV === 'production') throw new Error('Local deployment is disabled in production');
const envPath = new URL('../.env', import.meta.url);
let env = '';
try { env = readFileSync(envPath, 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const old = parse(env);
if (old.CREDENTIAL_CHAIN_ENABLED === 'true') {
  if (old.CREDENTIAL_CHAIN_ID !== '31337' || old.CREDENTIAL_CHAIN_RPC_URL !== 'http://127.0.0.1:8545')
    throw new Error('Existing chain configuration is not local. Review .env before deploying.');
}
const clients = await localClients(8545);
let address = old.CREDENTIAL_CHAIN_CONTRACT_ADDRESS;
if (address) {
  if (old.CREDENTIAL_CHAIN_ID !== '31337' || old.CREDENTIAL_CHAIN_RPC_URL !== clients.rpc)
    throw new Error('Existing contract belongs to another configuration. Review .env.');
  const code = await clients.publicClient.getBytecode({ address });
  if (!code || code === '0x') throw new Error('Configured contract is missing. Review local chain state before redeploying.');
  const owner = await clients.publicClient.readContract({ address, abi: [{ type: 'function', name: 'owner', stateMutability: 'view', inputs: [], outputs: [{ type: 'address' }] }], functionName: 'owner' });
  if (owner.toLowerCase() !== localAccount().address.toLowerCase()) throw new Error('Unexpected registry owner');
  await clients.publicClient.readContract({ address, abi: [{ type: 'function', name: 'isRevoked', stateMutability: 'view', inputs: [{ type: 'bytes32' }], outputs: [{ type: 'bool' }] }], functionName: 'isRevoked', args: ['0x' + '00'.repeat(32)] });
} else {
  address = (await deployRegistry(clients)).address;
}
const values = {
  CREDENTIAL_CHAIN_ENABLED: 'true', CREDENTIAL_CHAIN_RPC_URL: clients.rpc, CREDENTIAL_CHAIN_ID: '31337',
  CREDENTIAL_CHAIN_CONTRACT_ADDRESS: address,
  CREDENTIAL_CHAIN_PRIVATE_KEY: bytesToHex(localAccount().getHdKey().privateKey),
  CREDENTIAL_CHAIN_CONFIRMATIONS: '1',
};
for (const [key, value] of Object.entries(values)) {
  const pattern = new RegExp('^' + key + '=.*$', 'm');
  if (pattern.test(env)) env = env.replace(pattern, key + '=' + value);
  else env += '\n' + key + '=' + value + '\n';
}
writeFileSync(envPath, env);
console.log('Registry deployed: ' + address + '. Local settings saved to apps/api/.env.');

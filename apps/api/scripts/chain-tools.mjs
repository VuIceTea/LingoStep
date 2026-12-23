import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import solc from 'solc';
import { createPublicClient, createWalletClient, http } from 'viem';
import { mnemonicToAccount } from 'viem/accounts';

const require = createRequire(import.meta.url);
export const localMnemonic = 'test test test test test test test test test test test junk';
export const localAccount = () => mnemonicToAccount(localMnemonic);

export function anvilBinary() {
  const platform = { win32: 'win32', linux: 'linux', darwin: 'darwin' }[process.platform];
  const arch = { x64: 'amd64', arm64: 'arm64' }[process.arch];
  if (!platform || !arch) throw new Error('Unsupported Anvil platform');
  const manifest = require.resolve('@foundry-rs/anvil-' + platform + '-' + arch + '/package.json');
  return join(dirname(manifest), 'bin', process.platform === 'win32' ? 'anvil.exe' : 'anvil');
}

export async function localClients(port) {
  const rpc = 'http://127.0.0.1:' + port;
  const chain = { id: 31337, name: 'LingoStep local', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    rpcUrls: { default: { http: [rpc] } } };
  const transport = http(rpc, { timeout: 3000, retryCount: 0 });
  const publicClient = createPublicClient({ chain, transport });
  if (await publicClient.getChainId() !== 31337) throw new Error('Expected local chain 31337');
  const version = await publicClient.request({ method: 'web3_clientVersion' });
  if (!version.toLowerCase().includes('anvil')) throw new Error('Expected an Anvil node');
  return { publicClient, wallet: createWalletClient({ chain, transport, account: localAccount() }), rpc };
}

export async function deployRegistry(clients) {
  const source = readFileSync(new URL('../contracts/CredentialRegistry.sol', import.meta.url), 'utf8');
  const input = { language: 'Solidity', sources: { 'CredentialRegistry.sol': { content: source } },
    settings: { evmVersion: 'paris', optimizer: { enabled: true, runs: 200 },
      outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } } };
  const output = JSON.parse(solc.compile(JSON.stringify(input)));
  const errors = (output.errors ?? []).filter(e => e.severity === 'error');
  if (errors.length) throw new Error(errors.map(e => e.formattedMessage).join('\n'));
  const artifact = output.contracts['CredentialRegistry.sol'].CredentialRegistry;
  const hash = await clients.wallet.deployContract({ abi: artifact.abi, bytecode: '0x' + artifact.evm.bytecode.object });
  const receipt = await clients.publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== 'success' || !receipt.contractAddress) throw new Error('Registry deployment failed');
  return { address: receipt.contractAddress, abi: artifact.abi };
}

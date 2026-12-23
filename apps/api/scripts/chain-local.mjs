import { mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { anvilBinary, localMnemonic } from './chain-tools.mjs';

mkdirSync(new URL('../.local-chain/', import.meta.url), { recursive: true });
const state = fileURLToPath(new URL('../.local-chain/state.json', import.meta.url));
const child = spawn(anvilBinary(), ['--host', '127.0.0.1', '--port', '8545', '--chain-id', '31337',
  '--mnemonic', localMnemonic, '--state', state, '--state-interval', '1', '--silent'], { stdio: 'inherit' });
console.log('Starting LingoStep local chain at http://127.0.0.1:8545');
child.on('error', error => { console.error(error.message); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 0; });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));

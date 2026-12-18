// Runs a command with one test wallet's key in the child process environment only.
// The key is read from ../../wallets/testnet-wallets.json (git-ignored) and is never printed or written.
// Usage: node scripts/run-with-wallet.mjs <role> <command...>
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const [role, cmd, ...args] = process.argv.slice(2);
if (!role || !cmd) {
  console.error('usage: node scripts/run-with-wallet.mjs <role> <command...>');
  process.exit(2);
}
const file = fileURLToPath(new URL('../../wallets/testnet-wallets.json', import.meta.url));
const wallet = JSON.parse(readFileSync(file, 'utf8')).wallets.find((w) => w.role === role);
if (!wallet) {
  console.error(`no wallet with role "${role}"`);
  process.exit(2);
}
console.log(`Using ${role} wallet ${wallet.address}`);
const env = {
  ...process.env,
  BSC_TESTNET_PRIVATE_KEY: wallet.privateKey,
  BSC_TESTNET_RPC_URL: process.env.BSC_TESTNET_RPC_URL ?? 'https://bsc-testnet-rpc.publicnode.com',
};
const r = spawnSync(cmd === 'hardhat' ? 'npx' : cmd, cmd === 'hardhat' ? ['hardhat', ...args] : args, {
  env,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
process.exit(r.status ?? 1);

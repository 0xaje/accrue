// Local dev: starts Next.js with the simulator's test key in the server process environment only.
// The key is read from ../../wallets/testnet-wallets.json (git-ignored) when present; never printed or written.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = fileURLToPath(new URL('../../wallets/testnet-wallets.json', import.meta.url));
const env = { ...process.env, ACCRUE_DEV_WALLET: process.env.ACCRUE_DEV_WALLET ?? '1' };
if (existsSync(file)) {
  const wallets = JSON.parse(readFileSync(file, 'utf8')).wallets;
  const sim = wallets.find((x) => x.role === 'simulator');
  if (sim && !env.SIMULATOR_PRIVATE_KEY) {
    env.SIMULATOR_PRIVATE_KEY = sim.privateKey;
    console.log(`Customer simulator wallet: ${sim.address}`);
  }
  if (env.ACCRUE_DEV_WALLET === '1') {
    // Development-only browser test wallet (app/api/dev-wallet). Keys stay in this server process.
    // The deployment wallet is never offered to the browser: it only deploys.
    const roles = wallets.filter((w) => w.role !== 'deployer');
    env.ACCRUE_DEV_WALLETS = JSON.stringify(Object.fromEntries(roles.map((w) => [w.role, w.privateKey])));
    console.log(`Dev test wallet roles: ${roles.map((w) => w.role).join(', ')}`);
  }
}
const port = process.env.PORT ?? '3000';
spawn('npx', ['next', 'dev', '-p', port], { cwd: fileURLToPath(new URL('..', import.meta.url)), env, stdio: 'inherit', shell: process.platform === 'win32' }).on('exit', (c) => process.exit(c ?? 0));

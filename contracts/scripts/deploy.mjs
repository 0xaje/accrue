// Deploys Accrue to BSC testnet with the dedicated deployment wallet, then writes deployments/bsc-testnet.json.
// Run through `npm run deploy:bsc`, which runs the tests and compiles first and passes the key in the
// environment only (scripts/run-with-wallet.mjs). The key is never printed or written.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { createPublicClient, createWalletClient, http } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { bscTestnet } from 'viem/chains';

// The only wallet allowed to deploy this project's Accrue. Deploying your own copy: set ACCRUE_DEPLOYER to your address.
const DEPLOYER = process.env.ACCRUE_DEPLOYER ?? '0xa1F8752F6E3d8589eCdf1D726F5f661b4B3db842';
// Zama's official confidential USDC mock on BSC testnet (protocol-registry: BNB_CONFIDENTIAL_USDC_MOCK) and its ERC-20.
const CUSDC_MOCK = '0xbD875FBC6048461f703691793049Da082CeF9e78';
const USDC_MOCK = '0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC';
const DAY_LENGTH = 86_400n; // real days
const WINDOW_DAYS = 30;
const APPLICATION_COOLDOWN = 600n; // 10 minutes on testnet so the demo can be replayed
// BSC testnet pays 0.1 gwei. Public RPCs sometimes quote 0, and a zero-fee transaction is never mined.
const PRIORITY_FEE = 100_000_000n;
const MAX_FEE = 200_000_000n;

const key = process.env.BSC_TESTNET_PRIVATE_KEY;
if (!key) throw new Error('BSC_TESTNET_PRIVATE_KEY is not set (run through npm run deploy:bsc)');
const account = privateKeyToAccount(key);
if (account.address !== DEPLOYER) throw new Error(`refusing to deploy: ${account.address} is not the deployment wallet ${DEPLOYER}`);

const transport = http(process.env.BSC_TESTNET_RPC_URL ?? 'https://bsc-testnet-dataseed.bnbchain.org', { timeout: 30_000 });
const publicClient = createPublicClient({ chain: bscTestnet, transport });
const walletClient = createWalletClient({ account, chain: bscTestnet, transport });
const chainId = await publicClient.getChainId();
if (chainId !== 97) throw new Error(`refusing to deploy: expected BSC testnet (97), got ${chainId}`);

const artifact = JSON.parse(readFileSync(new URL('../artifacts/contracts/Accrue.sol/Accrue.json', import.meta.url), 'utf8'));
const args = [CUSDC_MOCK, DAY_LENGTH, WINDOW_DAYS, APPLICATION_COOLDOWN];
console.log('Deployer', account.address, '· balance', Number(await publicClient.getBalance({ address: account.address })) / 1e18, 'tBNB');

const hash = await walletClient.deployContract({
  abi: artifact.abi,
  bytecode: artifact.bytecode,
  args,
  maxPriorityFeePerGas: PRIORITY_FEE,
  maxFeePerGas: MAX_FEE,
});
console.log('Deployment transaction', hash);
const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 180_000 });
if (receipt.status !== 'success' || !receipt.contractAddress) throw new Error(`deployment failed: ${receipt.status}`);
const accrue = receipt.contractAddress;

// Read the settings back from the deployed contract before recording anything.
const read = (functionName) => publicClient.readContract({ address: accrue, abi: artifact.abi, functionName });
const [token, dayLength, windowDays, cooldown] = await Promise.all([read('token'), read('dayLength'), read('windowDays'), read('applicationCooldown')]);
if (token.toLowerCase() !== CUSDC_MOCK.toLowerCase() || dayLength !== DAY_LENGTH || Number(windowDays) !== WINDOW_DAYS || cooldown !== APPLICATION_COOLDOWN)
  throw new Error('deployed contract settings do not match');
const code = await publicClient.getCode({ address: accrue });
if (!code || code === '0x') throw new Error('no code at the deployed address');

const out = {
  version: 2,
  network: 'bscTestnet',
  chainId,
  accrue,
  token: CUSDC_MOCK,
  underlying: USDC_MOCK,
  dayLength: Number(DAY_LENGTH),
  windowDays: WINDOW_DAYS,
  applicationCooldown: Number(APPLICATION_COOLDOWN),
  deployer: account.address,
  deploymentTx: hash,
  deployedAtBlock: Number(receipt.blockNumber),
  deploymentGasUsed: Number(receipt.gasUsed),
  deployedBytecodeBytes: (code.length - 2) / 2,
};
mkdirSync(new URL('../../deployments/', import.meta.url), { recursive: true });
writeFileSync(new URL('../../deployments/bsc-testnet.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
console.log(out);

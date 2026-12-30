import { defineChain, fallback, http, parseUnits } from 'viem';
import { bscTestnet } from 'viem/chains';

import { deployment } from './generated';

/** BSC testnet pays 0.1 gwei. Public RPCs sometimes quote 0, and a zero-fee transaction is never mined. */
export const MIN_PRIORITY_FEE = 100_000_000n; // 0.1 gwei
export const chain = defineChain({
  ...bscTestnet,
  fees: {
    async defaultPriorityFee({ client }) {
      try {
        const quoted = BigInt(await client.request({ method: 'eth_maxPriorityFeePerGas' }));
        return quoted > MIN_PRIORITY_FEE ? quoted : MIN_PRIORITY_FEE;
      } catch {
        return MIN_PRIORITY_FEE;
      }
    },
  },
});
/** How long to wait for a transaction before telling the user something is wrong. */
export const RECEIPT_TIMEOUT_MS = 90_000;
/**
 * Free BSC testnet RPCs for ordinary reads and sends, tried in order. Accrue never scans event logs: history comes
 * from records the contract keeps, and transactions are found from block receipts (see HISTORY_RPC_URL).
 */
export const RPC_URLS = [
  ...new Set([
    process.env.NEXT_PUBLIC_BSC_TESTNET_RPC_URL ?? 'https://bsc-testnet-rpc.publicnode.com',
    'https://bsc-testnet-dataseed.bnbchain.org',
    'https://data-seed-prebsc-1-s1.bnbchain.org:8545',
  ]),
];
export const RPC_URL = RPC_URLS[0];
/** BNB Chain's own endpoint keeps old receipts (publicnode and drpc forget them after a few hours). */
export const HISTORY_RPC_URL = 'https://bsc-testnet-dataseed.bnbchain.org';
/** Ordinary reads and sends: moves to the next RPC when one is down. */
export const rpcTransport = () => fallback(RPC_URLS.map((u) => http(u, { timeout: 20_000 })));

export const ACCRUE = (process.env.NEXT_PUBLIC_ACCRUE_ADDRESS ?? deployment.accrue) as `0x${string}`;
export const LEGACY = ACCRUE.toLowerCase() === '0x2594222d35d2a6366f82df6d0d421976e0b745f0';
export const TOKEN = (process.env.NEXT_PUBLIC_TOKEN_ADDRESS ?? deployment.token) as `0x${string}`;
export const UNDERLYING = (process.env.NEXT_PUBLIC_UNDERLYING_ADDRESS ?? deployment.underlying) as `0x${string}`;
export const DEPLOYED_AT_BLOCK = BigInt(deployment.deployedAtBlock);
export const COOLDOWN_SECONDS = deployment.applicationCooldown;
export const WINDOW_DAYS = deployment.windowDays;

export const EXPLORER = 'https://testnet.bscscan.com';
export const txUrl = (h: string) => `${EXPLORER}/tx/${h}`;
export const addrUrl = (a: string) => `${EXPLORER}/address/${a}`;

export const DECIMALS = 6;
export const toUnits = (dollars: number | string) => parseUnits(String(dollars || 0), DECIMALS);
export const fromUnits = (v: bigint) => Number(v) / 10 ** DECIMALS;
export const money = (v: bigint | number, opts: { cents?: boolean } = {}) => {
  const n = typeof v === 'bigint' ? fromUnits(v) : v;
  return n.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: opts.cents === false ? 0 : 2,
    maximumFractionDigits: opts.cents === false ? 0 : 2,
  });
};
export const short = (a?: string, n = 4) => (a ? `${a.slice(0, 2 + n)}…${a.slice(-n)}` : '');

export const LOAN_STATUS = ['None', 'Pending', 'Active', 'Rejected', 'Repaid', 'Defaulted'] as const;
export type LoanStatus = (typeof LOAN_STATUS)[number];

export const erc20Abi = [
  { type: 'function', name: 'mint', stateMutability: 'nonpayable', inputs: [{ name: 'to', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [] },
  { type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'a', type: 'address' }], outputs: [{ type: 'uint256' }] },
] as const;

export const tokenAbi = [
  { type: 'function', name: 'setOperator', stateMutability: 'nonpayable', inputs: [{ name: 'operator', type: 'address' }, { name: 'until', type: 'uint48' }], outputs: [] },
  { type: 'function', name: 'isOperator', stateMutability: 'view', inputs: [{ name: 'holder', type: 'address' }, { name: 'spender', type: 'address' }], outputs: [{ type: 'bool' }] },
  { type: 'function', name: 'confidentialBalanceOf', stateMutability: 'view', inputs: [{ name: 'a', type: 'address' }], outputs: [{ type: 'bytes32' }] },
] as const;

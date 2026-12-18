'use client';

import type { ZamaSDK } from '@zama-fhe/sdk';
import { type Abi, type Address, type Hex, type PublicClient, createPublicClient, decodeEventLog, fallback, http, parseAbiItem, toHex } from 'viem';

import { ACCRUE, HISTORY_RPC_URL, RPC_URL, chain } from './config';
import { accrueAbi } from './generated';

export type Handle = Hex;
export const ZERO_HANDLE = `0x${'0'.repeat(64)}` as Hex;
export const isSet = (h?: string | null): h is Hex => !!h && h !== ZERO_HANDLE;

/** Encrypt a uint64 amount for Accrue, bound to the sender's address. Runs in the browser (WASM). */
export async function encryptAmount(sdk: ZamaSDK, user: Address, amount: bigint, contract: Address = ACCRUE) {
  const { encryptedValues, inputProof } = await sdk.encrypt({
    values: [{ value: amount, type: 'euint64' }],
    contractAddress: contract,
    userAddress: user,
  });
  const h = encryptedValues[0] as unknown;
  return {
    handle: (typeof h === 'string' ? h : toHex(h as Uint8Array)) as Hex,
    proof: (typeof inputProof === 'string' ? inputProof : toHex(inputProof as Uint8Array)) as Hex,
  };
}

/** User decryption through the Zama relayer + KMS. Needs the user's EIP-712 permit (wallet signature). */
export async function decryptHandle(sdk: ZamaSDK, handle: Hex, contract: Address = ACCRUE) {
  const out = (await sdk.decryption.decryptValues([{ encryptedValue: handle, contractAddress: contract }])) as Record<
    string,
    bigint | boolean
  >;
  return out[handle] ?? out[handle.toLowerCase()];
}

/** Public decryption of a handle marked publicly decryptable; returns the KMS proof for on-chain verification. */
export async function publicDecrypt(sdk: ZamaSDK, handle: Hex, attempts = 30) {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const r = await sdk.decryption.decryptPublicValues([handle]);
      const clear = (r.clearValues as Record<string, unknown>)[handle];
      return { value: clear as boolean | bigint, proof: r.decryptionProof as Hex };
    } catch (e) {
      last = e;
      await new Promise((res) => setTimeout(res, 4_000));
    }
  }
  throw last;
}

export function explainError(e: unknown): string {
  const err = e as { shortMessage?: string; message?: string; cause?: { data?: { errorName?: string } } };
  const name = err?.cause?.data?.errorName;
  if (name) return humanError(name);
  const msg = err?.shortMessage ?? err?.message ?? String(e);
  const m = msg.match(/reverted with the following reason:\s*(\w+)|Error: (\w+)\(/);
  if (m) return humanError(m[1] ?? m[2]);
  // Errors raised inside Zama's own contracts (input verifier, KMS verifier) are not in Accrue's ABI.
  if (/reverted with the following signature/i.test(msg) || /InvalidKMSSignatures|KMSInvalidSigner|InvalidSigner|SignaturesVerificationFailed/.test(msg))
    return 'Rejected by Zama’s on-chain verifier: the proof or signature does not check out.';
  if (/User rejected|denied/i.test(msg)) return 'You cancelled in your wallet.';
  if (/not entitled|not authorized/i.test(msg)) return 'Refused by the Zama access list: this wallet is not allowed to decrypt this value.';
  return msg.split('\n')[0].slice(0, 220);
}

const ERRORS: Record<string, string> = {
  AlreadyRegistered: 'This wallet is already registered as a merchant.',
  NotRegistered: 'That address is not a registered Accrue merchant.',
  SelfPayment: 'A merchant cannot pay themselves (or borrow from their own offer).',
  LenderCannotPayBorrower: 'A lender cannot pay a merchant they are lending to — it would fake revenue.',
  InvalidTerms: 'Those offer terms are out of range.',
  UnknownOffer: 'No such offer.',
  UnknownLoan: 'No such loan.',
  NotLender: 'Only the lender who owns this offer can do that.',
  NotMerchant: 'Only the borrowing merchant can do that.',
  OfferInactive: 'This offer is paused.',
  LoanOutstanding: 'You already have an open advance. Repay it first.',
  NotEnoughPayers: 'Not enough distinct paying customers yet for this offer.',
  CooldownActive: 'Please wait for the application cooldown before asking again.',
  WrongStatus: 'The loan is not in the right state for that step.',
  TermNotOver: 'The loan term has not ended yet.',
  AlreadyClaimed: 'Repayments for this loan were already claimed.',
  InvalidMilestone: 'That milestone was already reached or is not 25, 50 or 75%.',
  TooManyAuditors: 'A merchant can have at most five auditors.',
  InvalidKMSSignatures: 'The reveal proof does not match the encrypted value — rejected.',
  UnknownProof: 'No such revenue proof.',
  AlreadyRevealed: 'That proof has already been published.',
  EmptyName: 'Please enter a business name (1–64 characters).',
};
const humanError = (name: string) => ERRORS[name] ?? name;

// ── Event feed (public view) ─────────────────────────────────────────

export const events = {
  payment: parseAbiItem(
    'event PaymentReceived(address indexed merchant, address indexed payer, uint64 indexed paymentIndex, bytes32 amount, bool firstTimePayer)',
  ),
  advance: parseAbiItem('event AdvanceRequested(uint256 indexed loanId, address indexed merchant, uint256 indexed offerId, bytes32 approved)'),
  decision: parseAbiItem('event DecisionRevealed(uint256 indexed loanId, bool approved)'),
  repayment: parseAbiItem('event RepaymentAccrued(uint256 indexed loanId, bytes32 amount)'),
  repaid: parseAbiItem('event LoanRepaid(uint256 indexed loanId, address indexed merchant)'),
  milestone: parseAbiItem('event MilestoneRevealed(uint256 indexed loanId, uint16 pct, bool reached)'),
  offer: parseAbiItem('event OfferCreated(uint256 indexed offerId, address indexed lender, string label)'),
  proof: parseAbiItem('event ProofRequested(uint256 indexed proofId, address indexed merchant, address indexed audience, uint64 threshold, string purpose)'),
  proofRevealed: parseAbiItem('event ProofRevealed(uint256 indexed proofId, address indexed merchant, bool result)'),
  registered: parseAbiItem('event MerchantRegistered(address indexed merchant, string name)'),
};

/** Looks up known transactions and blocks on BNB Chain's own endpoint, which keeps old receipts. */
export const historyClient = createPublicClient({ chain, transport: fallback([http(HISTORY_RPC_URL, { timeout: 25_000 }), http(RPC_URL)]) });

/** A log from an Accrue transaction, as found in a block's receipts. */
export type AccrueLog = { address: Address; data: Hex; topics: [Hex, ...Hex[]]; transactionHash: Hex; blockNumber: bigint; logIndex: number };

type RawReceipt = { transactionHash: Hex; logs: { address: Address; data: Hex; topics: [Hex, ...Hex[]]; logIndex: Hex }[] };
const blockLogs = new Map<bigint, Promise<AccrueLog[]>>(); // finished blocks never change

/** Every Accrue log in one block, from that block's receipts (no eth_getLogs, so nothing is pruned). */
export function accrueLogsInBlock(block: bigint): Promise<AccrueLog[]> {
  let hit = blockLogs.get(block);
  if (!hit) {
    const request = historyClient.request as unknown as (a: { method: string; params: unknown[] }) => Promise<RawReceipt[] | null>;
    hit = request({ method: 'eth_getBlockReceipts', params: [toHex(block)] }).then((receipts) => {
      if (!receipts) throw new Error(`block ${block} receipts unavailable`);
      return receipts.flatMap((r) =>
        r.logs
          .filter((l) => l.address.toLowerCase() === ACCRUE.toLowerCase())
          .map((l) => ({ address: l.address, data: l.data, topics: l.topics, transactionHash: r.transactionHash, blockNumber: block, logIndex: Number(l.logIndex) })),
      );
    });
    hit.catch(() => blockLogs.delete(block)); // retry on the next call
    blockLogs.set(block, hit);
  }
  return hit;
}

async function inBatches<T, R>(items: T[], size: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  return out;
}

/**
 * Accrue's recent activity, oldest first. The contract lists every block where it changed state, so this reads
 * exactly those blocks' receipts and never depends on how long an RPC keeps event logs.
 */
export async function fetchActivityLogs(client: PublicClient, maxBlocks = 60): Promise<AccrueLog[]> {
  const count = (await client.readContract({ address: ACCRUE, abi: accrueAbi, functionName: 'activityCount' })) as bigint;
  if (count === 0n) return [];
  const from = count > BigInt(maxBlocks) ? count - BigInt(maxBlocks) : 0n;
  const blocks = (await client.readContract({ address: ACCRUE, abi: accrueAbi, functionName: 'activityBlocks', args: [from, BigInt(maxBlocks)] })) as readonly bigint[];
  const logs = await inBatches([...blocks].map(BigInt), 6, accrueLogsInBlock);
  return logs.flat().sort((a, b) => (a.blockNumber === b.blockNumber ? a.logIndex - b.logIndex : a.blockNumber < b.blockNumber ? -1 : 1));
}

/** The transaction that made payment `index` to `merchant`, found from the block the contract recorded. */
export async function paymentTxHash(merchant: Address, index: number, block: bigint): Promise<Hex | undefined> {
  for (const log of await accrueLogsInBlock(block)) {
    try {
      const ev = decodeEventLog({ abi: accrueAbi, data: log.data, topics: log.topics });
      if (ev.eventName !== 'PaymentReceived') continue;
      const a = ev.args as { merchant: Address; paymentIndex: bigint };
      if (a.merchant.toLowerCase() === merchant.toLowerCase() && Number(a.paymentIndex) === index) return log.transactionHash;
    } catch {}
  }
  return undefined;
}

export type { Abi };

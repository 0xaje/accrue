'use client';

import { parseEventLogs } from 'viem';
import { demoKey } from './pilot';
import type { Address, Hex } from 'viem';

import { encryptAmount, publicDecrypt } from './accrue-client';
import { ACCRUE } from './config';
import { accrueAbi } from './generated';
import type { useTx } from './use-tx';

type Tx = ReturnType<typeof useTx>;
const c = { address: ACCRUE, abi: accrueAbi } as const;

/** All Accrue writes in one place. Each returns after the transaction is mined. */
export const actions = {
  register: (tx: Tx, name: string) =>
    tx.run(`Register “${name}” as a merchant`, ({ send }) => send({ ...c, functionName: 'registerMerchant', args: [name] })),

  pay: (tx: Tx, merchant: Address, amount: bigint, label = 'Pay merchant (encrypted amount)') =>
    tx.run(label, async ({ send, setPhase }) => {
      setPhase('encrypting');
      const e = await encryptAmount(tx.sdk, tx.address!, amount);
      return send({ ...c, functionName: 'pay', args: [merchant, e.handle, e.proof] });
    }),

  grantAuditor: (tx: Tx, auditor: Address) =>
    tx.run('Grant auditor read access', ({ send }) => send({ ...c, functionName: 'grantAuditor', args: [auditor] })),
  revokeAuditor: (tx: Tx, auditor: Address) =>
    tx.run('Revoke auditor', ({ send }) => send({ ...c, functionName: 'revokeAuditor', args: [auditor] })),
  refresh: (tx: Tx, merchant: Address) =>
    tx.run('Roll the 30-day window forward', ({ send }) => send({ ...c, functionName: 'refreshRevenue', args: [merchant] })),

  createOffer: (
    tx: Tx,
    o: { label: string; advanceBps: number; repayBps: number; feeBps: number; minPayers: number; termDays: number; minRevenue: bigint; maxAdvance: bigint },
  ) =>
    tx.run(`Publish offer “${o.label}”`, ({ send }) =>
      send({
        ...c,
        functionName: 'createOffer',
        args: [o.label, o.advanceBps, o.repayBps, o.feeBps, o.minPayers, o.termDays, o.minRevenue, o.maxAdvance],
      }),
    ),
  fundOffer: (tx: Tx, offerId: bigint, amount: bigint) =>
    tx.run(`Fund offer #${offerId} (encrypted)`, async ({ send, setPhase }) => {
      setPhase('encrypting');
      const e = await encryptAmount(tx.sdk, tx.address!, amount);
      return send({ ...c, functionName: 'fundOffer', args: [offerId, e.handle, e.proof] });
    }),
  withdraw: (tx: Tx, offerId: bigint, amount: bigint) =>
    tx.run(`Withdraw from offer #${offerId} (encrypted, capped)`, async ({ send, setPhase }) => {
      setPhase('encrypting');
      const e = await encryptAmount(tx.sdk, tx.address!, amount);
      return send({ ...c, functionName: 'withdrawLiquidity', args: [offerId, e.handle, e.proof] });
    }),
  setActive: (tx: Tx, offerId: bigint, active: boolean) =>
    tx.run(`${active ? 'Resume' : 'Pause'} offer #${offerId}`, ({ send }) => send({ ...c, functionName: 'setOfferActive', args: [offerId, active] })),

  requestAdvance: (tx: Tx, offerId: bigint, amount: bigint) =>
    tx.run(`Request an encrypted advance from offer #${offerId}`, async ({ send, setPhase }) => {
      setPhase('encrypting');
      const e = await encryptAmount(tx.sdk, tx.address!, amount);
      const result = await send({ ...c, functionName: 'requestAdvance', args: [offerId, e.handle, e.proof] });
      const [event] = parseEventLogs({ abi: accrueAbi, eventName: 'AdvanceRequested', logs: result.receipt.logs.filter(log=>log.address.toLowerCase()===ACCRUE.toLowerCase()) });
      if (event && offerId===2n) {
        try { localStorage.setItem(demoKey(ACCRUE,event.args.merchant),String(event.args.loanId)); } catch { /* storage can be disabled */ }
      }
      return result;
    }),

  /** Public decryption of the decision bit via the Zama KMS, then on-chain verification. Anyone may call. */
  revealDecision: (tx: Tx, loanId: bigint, approvedHandle: Hex) =>
    tx.run(`Reveal decision for advance #${loanId}`, async ({ send, setPhase }) => {
      setPhase('revealing');
      const r = await publicDecrypt(tx.sdk, approvedHandle);
      await send({ ...c, functionName: 'revealDecision', args: [loanId, Boolean(r.value), r.proof] });
      return Boolean(r.value);
    }),

  repayEarly: (tx: Tx, loanId: bigint, amount: bigint) =>
    tx.run(`Repay advance #${loanId} early (encrypted)`, async ({ send, setPhase }) => {
      setPhase('encrypting');
      const e = await encryptAmount(tx.sdk, tx.address!, amount);
      return send({ ...c, functionName: 'repayEarly', args: [loanId, e.handle, e.proof] });
    }),

  /** Two steps: compute the encrypted "owed == 0" bit, then reveal it with the KMS proof. */
  settle: (tx: Tx, loanId: bigint, readSettledHandle: () => Promise<Hex>) =>
    tx.run(`Prove advance #${loanId} is repaid`, async ({ send, setPhase }) => {
      let h = await readSettledHandle();
      if (BigInt(h) === 0n) {
        await send({ ...c, functionName: 'requestSettlement', args: [loanId] });
        h = await readSettledHandle();
      }
      setPhase('revealing');
      const r = await publicDecrypt(tx.sdk, h);
      await send({ ...c, functionName: 'finalizeSettlement', args: [loanId, Boolean(r.value), r.proof] });
      return Boolean(r.value);
    }),

  milestone: (tx: Tx, loanId: bigint, pct: number, readMilestoneHandle: () => Promise<Hex>) =>
    tx.run(`Ask: is ≥${pct / 100}% of advance #${loanId} repaid?`, async ({ send, setPhase }) => {
      await send({ ...c, functionName: 'requestMilestone', args: [loanId, pct] });
      const h = await readMilestoneHandle();
      setPhase('revealing');
      const r = await publicDecrypt(tx.sdk, h);
      await send({ ...c, functionName: 'revealMilestone', args: [loanId, Boolean(r.value), r.proof] });
      return Boolean(r.value);
    }),

  /** Selective disclosure: "my 30-day revenue >= threshold", computed on ciphertext and published as one verified bit. */
  proveRevenue: (tx: Tx, threshold: bigint, audience: Address, purpose: string) =>
    tx.run(`Prove 30-day revenue ≥ $${Number(threshold) / 1e6} (${purpose})`, async ({ send, setPhase }) => {
      await send({ ...c, functionName: 'proveRevenueAtLeast', args: [threshold, audience, purpose] });
      const ids = (await tx.client!.readContract({ ...c, functionName: 'proofsOf', args: [tx.address!] })) as readonly bigint[];
      const proofId = ids[ids.length - 1];
      const info = (await tx.client!.readContract({ ...c, functionName: 'proofInfo', args: [proofId] })) as readonly unknown[];
      setPhase('revealing');
      const r = await publicDecrypt(tx.sdk, info[7] as Hex);
      await send({ ...c, functionName: 'revealProof', args: [proofId, Boolean(r.value), r.proof] });
      return { proofId, result: Boolean(r.value) };
    }),
  revealProof: (tx: Tx, proofId: bigint, answer: Hex) =>
    tx.run(`Publish the answer of proof #${proofId}`, async ({ send, setPhase }) => {
      setPhase('revealing');
      const r = await publicDecrypt(tx.sdk, answer);
      await send({ ...c, functionName: 'revealProof', args: [proofId, Boolean(r.value), r.proof] });
      return Boolean(r.value);
    }),

  resolveMaturity: (tx: Tx, loanId: bigint) =>
    tx.run('Verify final balance and close advance', async ({ send, setPhase }) => {
      await send({ ...c, functionName: 'requestSettlement', args: [loanId] });
      const handle = await readLoanHandle(tx, loanId, 5);
      setPhase('revealing');
      const r = await publicDecrypt(tx.sdk, handle);
      if (r.value) return send({ ...c, functionName: 'finalizeSettlement', args: [loanId, true, r.proof] });
      return send({ ...c, functionName: 'markDefault', args: [loanId, r.proof] });
    }),
  claim: (tx: Tx, loanId: bigint) =>
    tx.run(`Claim repayments of advance #${loanId}`, ({ send }) => send({ ...c, functionName: 'claimRepayments', args: [loanId] })),
};

export async function readLoanHandle(tx: Tx, loanId: bigint, index: 4 | 5 | 6): Promise<Hex> {
  const h = await tx.client!.readContract({ ...c, functionName: 'loanHandles', args: [loanId] });
  return h[index] as Hex;
}

'use client';

import { ArrowDownToLine, CheckCircle2, Coins, Lock } from 'lucide-react';
import { useState } from 'react';
import { useReadContract } from 'wagmi';

import { accrueAbi } from '@/lib/generated';
import { LEGACY, chain } from '@/lib/config';
import { useTokenSetup } from '@/lib/hooks';
import { ACCRUE, RECEIPT_TIMEOUT_MS, TOKEN, UNDERLYING, erc20Abi, money, toUnits, tokenAbi } from '@/lib/config';
import { useTx } from '@/lib/use-tx';

import { Sealed } from './sealed';
import { Button, Card, Eyebrow, Field, TxStatus } from './ui';

/** Mint test USDC → shield into confidential cUSDCMock → authorise Accrue as operator. */
export function WalletSetup({ suggested = 1000, compact }: { suggested?: number; compact?: boolean }) {
  const tx = useTx();
  const setup = useTokenSetup(tx.address);
  const pending = useReadContract({address:ACCRUE,abi:accrueAbi,chainId:chain.id,functionName:'pendingPayout',
    args:tx.address ? [tx.address] : undefined, query:{enabled:!!tx.address && !LEGACY}});
  const [amount, setAmount] = useState(String(suggested));
  const [out, setOut] = useState('50');
  const pub = useReadContract({
    address: UNDERLYING,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: tx.address ? [tx.address] : undefined,
    query: { enabled: !!tx.address, refetchInterval: 15_000 },
  });

  async function getDollars() {
    const units = toUnits(amount);
    await tx.run(`Get confidential test dollars`, async ({ send, setPhase }) => {
      await send({ address: UNDERLYING, abi: erc20Abi, functionName: 'mint', args: [tx.address, units] });
      setPhase('encrypting');
      const token = tx.sdk.createWrappedToken(TOKEN);
      setPhase('signing');
      const { txHash } = await token.shield(units);
      setPhase('mining');
      const final = await tx.client!.waitForTransactionReceipt({ hash: txHash, timeout: RECEIPT_TIMEOUT_MS });
      if (final.status !== 'success') throw new Error('Shield transaction reverted.');
      if (!setup.data?.isOperator) {
        const until = Math.floor(Date.now() / 1000) + 3600;
        await send({ address: TOKEN, abi: tokenAbi, functionName: 'setOperator', args: [ACCRUE, until] });
      }
    });
  }

  async function cashOut() {
    const units = toUnits(out);
    await tx.run(`Cash out to public test USDC`, async ({ setPhase }) => {
      setPhase('signing');
      const token = tx.sdk.createWrappedToken(TOKEN);
      const r = await token.unshield(units, {
        onUnwrapSubmitted: () => setPhase('mining'),
        onFinalizing: () => setPhase('revealing'),
        onFinalizeSubmitted: () => setPhase('mining'),
      });
      const final = await tx.client!.waitForTransactionReceipt({ hash: r.txHash, timeout: RECEIPT_TIMEOUT_MS });
      if (final.status !== 'success') throw new Error('Unshield finalization reverted.');
    });
  }

  async function authorise() {
    await tx.run('Authorise Accrue to move cUSDC for you', async ({ send }) => {
      const until = Math.floor(Date.now() / 1000) + 3600;
      await send({ address: TOKEN, abi: tokenAbi, functionName: 'setOperator', args: [ACCRUE, until] });
    });
  }

  if (!tx.address) return null;
  return (
    <Card className={compact ? 'p-4 sm:p-5' : ''}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <Eyebrow>Your confidential wallet</Eyebrow>
          <p className="mt-1 text-sm text-ink-2">Test dollars only. The balance is encrypted on-chain; only you can unseal it.</p>
        </div>
      </div>
      {setup.data?.isOperator && <Button variant="ghost" onClick={() => tx.run('Revoke operator', ({send}) => send({address:TOKEN, abi:tokenAbi, functionName:'setOperator', args:[ACCRUE,0]}))}>Revoke permission</Button>}
      {pending.data && BigInt(pending.data) !== 0n && <details className="mt-3">
        <summary>Recover undelivered proceeds</summary>
        <Sealed label="Remaining payout" handle={pending.data} who="only you" />
        <Button variant="ghost" onClick={()=>tx.run('Retry payout',({send})=>send({address:ACCRUE,abi:accrueAbi,functionName:'retryPayout',args:[]}))}>Retry transfer</Button>
      </details>}
      <Permission isOperator={setup.data?.isOperator} onAllow={authorise} />
      <div className="mt-4">
        <Sealed handle={setup.data?.balanceHandle} contract={TOKEN} label="cUSDC balance" who="only you" />
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <Field label="Amount" prefix="$" type="number" min="1" max="100000" value={amount} onChange={(e) => setAmount(e.target.value)} hint="Mints public test USDC, then shields it with Zama." />
        <Button variant="gold" onClick={getDollars} loading={tx.phase !== 'idle' && tx.phase !== 'done' && tx.phase !== 'error'}>
          <Coins className="size-4" /> Get test dollars
        </Button>
      </div>
      <details className="mt-5 rounded-xl border border-line px-4 py-3">
        <summary className="cursor-pointer text-sm font-medium">Cash out to public test USDC</summary>
        <p className="mt-2 text-sm text-ink-2">
          Turns confidential dollars back into ordinary test USDC (Zama unshield: burn, then a KMS-verified release). The cashed-out amount
          becomes public.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Amount" prefix="$" type="number" min="0.01" step="0.01" value={out} onChange={(e) => setOut(e.target.value)} />
          <Button variant="ghost" onClick={cashOut} loading={tx.phase !== 'idle' && tx.phase !== 'done' && tx.phase !== 'error'}>
            <ArrowDownToLine className="size-4" /> Cash out
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted">
          Public test USDC in this wallet: <b className="text-ink">{pub.data !== undefined ? money(pub.data) : '…'}</b> (anyone can see this one)
        </p>
      </details>
      <TxStatus phase={tx.phase} hash={tx.hash} error={tx.error} />
    </Card>
  );
}

/** Plain-language state of the ERC-7984 operator permission Accrue needs. */
function Permission({ isOperator, onAllow }: { isOperator?: boolean; onAllow: () => void }) {
  if (isOperator === undefined) return null;
  if (isOperator) {
    return (
      <p className="mt-4 flex items-center gap-2 rounded-xl border border-ok/30 bg-ok-soft px-3.5 py-2.5 text-sm font-medium text-ok">
        <CheckCircle2 className="size-4 shrink-0" /> Accrue can move your test dollars · permission is on
      </p>
    );
  }
  return (
    <div className="mt-4 rounded-xl border border-gold/60 bg-gold-soft px-4 py-3.5">
      <p className="flex items-center gap-2 font-medium text-gold-ink">
        <Lock className="size-4 shrink-0" /> One step left: allow Accrue to move your test dollars
      </p>
      <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
        Accrue needs your permission to take payments, fund offers and collect repayments from your wallet. It can’t see your balance. The
        permission lasts one hour. “Get test dollars” below also asks for it.
      </p>
      <Button variant="ink" className="mt-3" onClick={onAllow}>
        Allow Accrue
      </Button>
    </div>
  );
}

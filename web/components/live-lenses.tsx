'use client';

import { Eye, Lock, ShieldX } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Address } from 'viem';
import { useAccount } from 'wagmi';

import { explainError } from '@/lib/accrue-client';
import { money, short } from '@/lib/config';
import { useMerchant, useMerchants } from '@/lib/hooks';
import { useBulkUnseal, usePayments } from '@/lib/payments';

import { Snapshot } from './snapshot';
import { Button, Card, Empty, Eyebrow, cx } from './ui';

const LENSES = [
  { key: 'merchant', label: 'Merchant', rule: 'Sees every amount. Only their own wallet can unseal them.' },
  { key: 'auditor', label: 'Auditor', rule: 'Sees revenue totals only if the merchant granted their wallet access.' },
  { key: 'lender', label: 'Lender', rule: 'V2 shares principal and verified milestones. V1 also exposes changing debt.' },
  { key: 'public', label: 'Public', rule: 'Sees who paid whom and when. Amounts are ciphertext handles.' },
] as const;
type Lens = (typeof LENSES)[number]['key'];

/** The same real ledger seen through each role's eyes, with a real unseal attempt from the connected wallet. */
export function LiveLenses() {
  const merchants = useMerchants();
  const list = (merchants.data ?? []).filter((m) => m.paymentCount > 0);
  const [pick, setPick] = useState<Address>();
  const target = pick ?? list[0]?.address;
  const m = useMerchant(target);
  const payments = usePayments(target, 6);
  const rows = (payments.data ?? []).slice(0, 6);
  const [lens, setLens] = useState<Lens>('public');
  const { address } = useAccount();
  const { values, unseal, state, error } = useBulkUnseal();

  const me = address?.toLowerCase();
  const isMerchant = !!me && me === target?.toLowerCase();
  const isAuditor = !!me && (m.data?.auditors ?? []).some((a) => a.toLowerCase() === me);
  useEffect(() => setLens(isMerchant ? 'merchant' : isAuditor ? 'auditor' : 'public'), [isMerchant, isAuditor]);
  const rule = LENSES.find((l) => l.key === lens)!;

  if (!merchants.data) return <Empty>Reading merchants from BNB Chain…</Empty>;
  if (!list.length) return <Empty>No merchant has been paid yet.</Empty>;

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Eyebrow>Live · who can see what</Eyebrow>
          <p className="mt-1 text-ink-2">Real payments from the contract. Pick a role to see what it gets, then try opening them with your own wallet.</p>
        </div>
        {list.length > 1 && (
          <select
            className="rounded-xl border border-line bg-paper px-3 py-2 text-sm"
            value={target}
            onChange={(e) => setPick(e.target.value as Address)}
            aria-label="Merchant"
          >
            {list.map((x) => (
              <option key={x.address} value={x.address}>
                {x.name}
              </option>
            ))}
          </select>
        )}
      </div>
      <div role="tablist" aria-label="View as" className="mt-4 inline-flex flex-wrap rounded-full border border-line bg-paper p-1">
        {LENSES.map((l) => (
          <button
            key={l.key}
            role="tab"
            aria-selected={lens === l.key}
            onClick={() => setLens(l.key)}
            className={cx('focus-ring rounded-full px-4 py-1.5 text-sm transition', lens === l.key ? 'bg-ink text-paper' : 'text-ink-2 hover:bg-paper-2')}
          >
            {l.label}
          </button>
        ))}
      </div>
      <p className="mt-3 text-[15px] font-medium">{rule.rule}</p>

      <p className="text-sm text-muted">Tabs change the display only. Your wallet determines access.</p>
      {lens === 'auditor' ? <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Snapshot merchant={target} />
      </div> : <div className="mt-4 overflow-hidden rounded-2xl border border-line">
        <div className="flex items-center justify-between bg-sealed px-4 py-2.5 text-[#d9d2bf]">
          <span className="font-mono text-xs uppercase tracking-widest">{m.data?.name} · latest payments</span>
          <span className="text-xs">{m.data?.paymentCount} in total</span>
        </div>
        <ul className="divide-y divide-line">
          {rows.map((p) => {
            const v = values[p.amount];
            return (
              <li key={`${p.merchant}-${p.index}`} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="text-sm">
                  {<span className="font-mono">{short(p.payer)}</span>}
                  <span className="ml-2 text-muted">{p.at ? new Date(p.at * 1000).toLocaleDateString() : ''}</span>
                </span>
                {lens === 'lender' ? (
                  <span className="text-sm text-muted">not visible to lenders</span>
                ) : v !== undefined && lens === 'merchant' ? (
                  <span className="font-display text-lg tabular-nums">{money(v)}</span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-sealed px-2 py-0.5 font-mono text-[11px] text-[#d9d2bf]">
                    <Lock className="size-3 text-gold" /> <span className="cipher">{p.amount.slice(0, 14)}…</span>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>}

      {lens === 'merchant' && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button variant="ghost" onClick={() => unseal(rows.map((p) => p.amount))} loading={state === 'working'} disabled={!address}>
            <Eye className="size-4" /> Try to unseal with my wallet
          </Button>
          <span className="text-sm text-muted">
            {!address
              ? 'Connect a wallet first.'
              : isMerchant
                ? 'You are this merchant: the Zama KMS will open these.'
                : 'Your wallet is not this merchant, so the Zama KMS should refuse. Try it.'}
          </span>
        </div>
      )}
      {state === 'error' && (
        <p className="mt-3 flex items-start gap-2 rounded-xl border border-no/30 bg-no-soft px-3 py-2.5 text-sm text-no">
          <ShieldX className="mt-0.5 size-4 shrink-0" /> Unseal result: {explainError(new Error(error))}
        </p>
      )}
      <p className="mt-3 text-xs text-muted">Single payments are readable by the merchant and the paying customer only; auditors receive rolling snapshots on v2.</p>
    </Card>
  );
}

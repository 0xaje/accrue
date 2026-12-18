'use client';

import { Eye, FileText, Lock } from 'lucide-react';
import Link from 'next/link';
import type { Address } from 'viem';

import { explainError } from '@/lib/accrue-client';
import { money, short } from '@/lib/config';
import { useBulkUnseal, usePayments } from '@/lib/payments';

import { Badge, Button, Card, Empty, Eyebrow } from './ui';

const SHOWN = 50;

export function PaymentHistory({ merchant }: { merchant: Address }) {
  const payments = usePayments(merchant);
  const { values, unseal, state, error } = useBulkUnseal();
  const list = payments.data ?? [];
  const shown = list.slice(0, SHOWN); // newest first
  const opened = shown.filter((p) => values[p.amount] !== undefined);
  const total = opened.reduce((s, p) => s + values[p.amount], 0n);

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Eyebrow>Payments received</Eyebrow>
          <p className="mt-1 text-ink-2">Every amount is sealed on-chain. Only you and the customer who paid can open it.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={() => unseal(shown.map((p) => p.amount))} loading={state === 'working'} disabled={!list.length}>
            <Eye className="size-4" /> Unseal all
          </Button>
          <Link href="/merchant/statement" className="focus-ring inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-paper hover:opacity-90">
            <FileText className="size-4" /> Statement
          </Link>
        </div>
      </div>
      {state === 'error' && <p className="mt-3 text-sm text-no">{explainError(new Error(error))}</p>}
      {opened.length > 0 && (
        <p className="mt-4 text-sm text-ink-2">
          Unsealed {opened.length} of {shown.length} · total <b className="text-ink">{money(total)}</b>
        </p>
      )}
      <div className="mt-4 overflow-x-auto">
        {payments.isLoading ? (
          <Empty>Reading your payments from BNB Chain…</Empty>
        ) : list.length === 0 ? (
          <Empty>No payments yet. Share your checkout link or simulate a customer.</Empty>
        ) : (
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-muted">
                <th className="py-2 pr-3 font-medium">#</th>
                <th className="py-2 pr-3 font-medium">When</th>
                <th className="py-2 pr-3 font-medium">Customer</th>
                <th className="py-2 pr-3 text-right font-medium">Amount</th>
                <th className="py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr key={`${p.merchant}-${p.index}`} className="border-b border-line/60 last:border-0">
                  <td className="py-2.5 pr-3 font-mono text-xs text-muted">{p.index}</td>
                  <td className="py-2.5 pr-3">{p.at ? new Date(p.at * 1000).toLocaleString() : '—'}</td>
                  <td className="py-2.5 pr-3">
                    <span className="font-mono text-xs">{short(p.payer)}</span> {p.firstTimePayer && <Badge tone="gold">new</Badge>}
                  </td>
                  <td className="py-2.5 pr-3 text-right">
                    {values[p.amount] !== undefined ? (
                      <span className="font-display text-lg tabular-nums">{money(values[p.amount])}</span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-md bg-sealed px-2 py-0.5 font-mono text-[11px]">
                        <Lock className="size-3 text-gold" /> <span className="cipher">{p.amount.slice(0, 10)}…</span>
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 text-right">
                    <Link href={`/receipt/${p.merchant}-${p.index}`} className="text-xs underline underline-offset-2">
                      receipt
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {list.length > SHOWN && (
        <p className="mt-3 text-sm text-muted">
          Showing your newest {SHOWN} of {list.length} payments.{' '}
          <Link href="/merchant/statement" className="underline">
            The statement
          </Link>{' '}
          lists every payment, month by month.
        </p>
      )}
    </Card>
  );
}

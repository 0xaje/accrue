'use client';

import { Download, Eye, Printer } from 'lucide-react';
import Link from 'next/link';
import { formatUnits } from 'viem';
import { useEffect, useMemo, useState } from 'react';

import { ConnectButton } from '@/components/connect-button';
import { LogoMark } from '@/components/logo';
import { Button, Card, Empty, Eyebrow, H1 } from '@/components/ui';
import { ACCRUE, fromUnits, money, short, txUrl } from '@/lib/config';
import { useMerchant } from '@/lib/hooks';
import { useBulkUnseal, usePayments } from '@/lib/payments';
import { useTx } from '@/lib/use-tx';

const monthKey = (t: number) => {
  const d = new Date(t * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const monthName = (k: string) => new Date(`${k}-01T00:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

export default function StatementPage() {
  const tx = useTx();
  const me = useMerchant(tx.address);
  const payments = usePayments(tx.address);
  const { values, unseal, state, error } = useBulkUnseal();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const months = useMemo(() => [...new Set((payments.data ?? []).map((p) => monthKey(p.at)))], [payments.data]);
  const [month, setMonth] = useState<string>();
  const current = month ?? months[0];
  const rows = (payments.data ?? []).filter((p) => monthKey(p.at) === current);
  const allOpen = rows.length > 0 && rows.every((p) => values[p.amount] !== undefined);
  const total = rows.reduce((s, p) => s + (values[p.amount] ?? 0n), 0n);
  const customers = new Set(rows.map((p) => p.payer.toLowerCase())).size;

  function downloadCsv() {
    const lines = [
      'payment_index,date_utc,customer,amount_usd,transaction',
      ...rows.map((p) => [p.index, new Date(p.at * 1000).toISOString(), p.payer, formatUnits(values[p.amount], 6), p.hash ?? ''].join(',')),
      `,,TOTAL,${formatUnits(total, 6)},`,
    ];
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `accrue-statement-${current}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!mounted) return null;
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 print:py-0">
      <div className="print:hidden">
        <Eyebrow>Merchant desk · statement</Eyebrow>
        <H1 className="mt-3 mb-2">Your monthly statement</H1>
        <p className="mb-8 max-w-2xl text-lg text-ink-2">
          Built in your browser from your own encrypted payments. The figures are decrypted only for you, and never leave this page unless you
          print or download them.
        </p>
      </div>
      {!tx.address ? (
        <Card className="max-w-xl">
          <p className="text-ink-2">Connect your merchant wallet.</p>
          <div className="mt-4">
            <ConnectButton />
          </div>
        </Card>
      ) : me.data && !me.data.registered ? (
        <Empty>This wallet is not a registered merchant. <Link className="underline" href="/merchant">Open a desk</Link>.</Empty>
      ) : payments.isLoading ? (
        <Empty>Reading your payments from BNB Chain…</Empty>
      ) : months.length === 0 ? (
        <Empty>No payments yet, so there is nothing to put on a statement.</Empty>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-2 print:hidden">
            {months.map((k) => (
              <button
                key={k}
                onClick={() => setMonth(k)}
                className={`focus-ring rounded-full border px-4 py-2 text-sm ${k === current ? 'border-gold bg-gold-soft font-medium' : 'border-line hover:border-ink/30'}`}
              >
                {monthName(k)}
              </button>
            ))}
            <span className="flex-1" />
            <Button variant="gold" onClick={() => unseal(rows.map((p) => p.amount))} loading={state === 'working'} disabled={allOpen}>
              <Eye className="size-4" /> {allOpen ? 'Unsealed' : 'Unseal this month'}
            </Button>
            <Button variant="ghost" onClick={() => window.print()} disabled={!allOpen}>
              <Printer className="size-4" /> Print / PDF
            </Button>
            <Button variant="ghost" onClick={downloadCsv} disabled={!allOpen}>
              <Download className="size-4" /> CSV
            </Button>
          </div>
          {state === 'error' && <p className="mb-4 text-sm text-no">{error}</p>}
          <Card className="print:border-0 print:p-0">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
              <div className="flex min-w-0 items-center gap-3">
                <LogoMark className="size-10 shrink-0" />
                <div className="min-w-0">
                  <p className="font-display text-2xl">{me.data?.name}</p>
                  <p className="break-all font-mono text-xs text-muted">{tx.address}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-sm text-muted">Statement for</p>
                <p className="font-display text-2xl">{current && monthName(current)}</p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4 border-b border-line py-5">
              <Stat k="Payments" v={String(rows.length)} />
              <Stat k="Customers" v={String(customers)} />
              <Stat k="Gross sales before repayments" v={allOpen ? money(total) : 'sealed'} />
            </div>
            <table className="mt-4 w-full text-[15px]">
              <thead>
                <tr className="border-b border-line text-left text-sm text-muted">
                  <th className="py-2 font-medium">Date</th>
                  <th className="py-2 font-medium">Customer</th>
                  <th className="py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={`${p.merchant}-${p.index}`} className="border-b border-line/60">
                    <td className="py-2.5">
                      {p.hash ? (
                        <a href={txUrl(p.hash)} target="_blank" rel="noreferrer" className="hover:underline">
                          {new Date(p.at * 1000).toLocaleString()}
                        </a>
                      ) : (
                        new Date(p.at * 1000).toLocaleString()
                      )}
                    </td>
                    <td className="py-2.5 font-mono text-sm">{short(p.payer)}</td>
                    <td className="py-2.5 text-right tabular-nums">{values[p.amount] !== undefined ? money(values[p.amount]) : '••••'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-6 text-xs text-muted">
              Each line is an Accrue payment on BNB Smart Chain testnet (contract {short(ACCRUE, 6)}). Amounts were decrypted by the Zama KMS for
              this merchant only. Testnet demonstration, no real money.
            </p>
          </Card>
        </>
      )}
    </div>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <p className="text-sm text-muted">{k}</p>
      <p className="font-display text-2xl tabular-nums">{v}</p>
    </div>
  );
}

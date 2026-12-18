'use client';

import { ArrowRight, Check, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { ConnectButton } from '@/components/connect-button';
import { Button, Card, Eyebrow, H1, cx } from '@/components/ui';
import { WalletSetup } from '@/components/wallet-setup';
import { useLoans, useMerchant, useOffers, useProofs, useTokenSetup } from '@/lib/hooks';
import { useTx } from '@/lib/use-tx';

/** A guided path through the whole product. Every tick is read from BNB Chain for the connected wallet. */
export default function DemoPage() {
  const tx = useTx();
  const setup = useTokenSetup(tx.address);
  const me = useMerchant(tx.address);
  const proofs = useProofs(tx.address);
  const loans = useLoans();
  const offers = useOffers();
  const [mounted, setMounted] = useState(false);
  const [sim, setSim] = useState<{ busy: boolean; msg?: string; ok?: boolean }>({ busy: false });
  useEffect(() => setMounted(true), []);

  const minPayers = Math.min(...(offers.data ?? []).filter((o) => o.active).map((o) => o.minPayers), 2);
  const myLoans = (loans.data ?? []).filter((l) => l.merchant.toLowerCase() === tx.address?.toLowerCase());
  const steps = [
    {
      title: 'Get test dollars and allow Accrue',
      body: 'Free test USDC, shielded into confidential dollars by Zama. Then allow Accrue to move them for you.',
      done: !!setup.data?.isOperator,
      href: undefined as string | undefined,
    },
    {
      title: 'Open your merchant desk',
      body: 'Register a business name. The name is public; everything you earn is not.',
      done: !!me.data?.registered,
      href: '/merchant',
    },
    {
      title: `Get paid by ${minPayers} different customers`,
      body: 'Use the simulated customers below, or pay yourself from a second wallet through your checkout link. Each amount is encrypted.',
      done: (me.data?.payerCount ?? 0) >= minPayers,
      progress: me.data?.registered
        ? (me.data?.payerCount ?? 0) >= minPayers
          ? `${me.data?.payerCount} customers (${minPayers} needed)`
          : `${me.data?.payerCount ?? 0} of ${minPayers} customers`
        : undefined,
      href: '/merchant',
    },
    {
      title: 'Prove your revenue without showing it',
      body: 'On your desk, create a proof for a landlord: “revenue ≥ $X”. The world sees yes or no, never the figure.',
      done: (proofs.data ?? []).some((p) => p.revealed),
      href: '/merchant',
    },
    {
      title: 'Request an advance',
      body: 'Ask a lender for working capital. Your revenue, the limit and your request are checked under encryption.',
      done: myLoans.length > 0,
      href: '/merchant',
    },
  ];
  const next = steps.findIndex((s) => !s.done);

  async function simulate() {
    setSim({ busy: true });
    try {
      const r = await fetch('/api/simulate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ merchant: tx.address }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? 'Simulator failed');
      setSim({ busy: false, ok: true, msg: `Simulated customer ${j.customer} paid you an encrypted amount.` });
      me.refetch();
    } catch (e) {
      setSim({ busy: false, ok: false, msg: (e as Error).message });
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <Eyebrow>Guided demo · five steps</Eyebrow>
      <H1 className="mt-3">Try the whole thing, start to finish.</H1>
      <p className="mt-4 max-w-2xl text-lg text-ink-2">
        Five steps on BNB Chain testnet. Each tick is read from the contract for your wallet, so you can stop and come back. You need a little test
        BNB for gas; the dollars are free.
      </p>
      {mounted && !tx.address && (
        <Card className="mt-8">
          <p className="text-ink-2">Connect a wallet on BSC testnet to start.</p>
          <div className="mt-4">
            <ConnectButton />
          </div>
        </Card>
      )}
      {mounted && tx.address && (
        <>
          <ol className="mt-10 grid gap-4">
            {steps.map((s, i) => (
              <li
                key={s.title}
                className={cx(
                  'flex gap-5 rounded-2xl border p-5 sm:p-6',
                  s.done ? 'border-ok/40 bg-ok-soft/40' : i === next ? 'border-gold bg-gold-soft' : 'border-line bg-card',
                )}
              >
                <span
                  className={cx(
                    'grid size-11 shrink-0 place-items-center rounded-full font-display text-xl',
                    s.done ? 'bg-ok text-white' : i === next ? 'bg-gold text-[#17150F]' : 'border border-line text-muted',
                  )}
                >
                  {s.done ? <Check className="size-5" /> : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-2xl leading-tight">{s.title}</p>
                  <p className="mt-1.5 text-[17px] leading-relaxed text-ink-2">{s.body}</p>
                  {s.progress && <p className="mt-2 text-sm font-medium">{s.progress}</p>}
                  {i === 0 && !s.done && (
                    <div className="mt-4">
                      <WalletSetup suggested={500} compact />
                    </div>
                  )}
                  {i === 2 && !s.done && me.data?.registered && (
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <Button variant="gold" onClick={simulate} loading={sim.busy}>
                        <Sparkles className="size-4" /> Simulate a customer
                      </Button>
                      {sim.msg && <span className={cx('text-sm', sim.ok ? 'text-ok' : 'text-no')}>{sim.msg}</span>}
                    </div>
                  )}
                  {s.href && !s.done && i === next && i !== 2 && (
                    <Link href={s.href} className="mt-3 inline-flex items-center gap-1.5 font-medium underline decoration-gold decoration-2 underline-offset-4">
                      Go to your desk <ArrowRight className="size-4" />
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ol>
          {next === -1 && (
            <Card className="mt-6">
              <p className="font-display text-2xl">All five done.</p>
              <p className="mt-2 text-ink-2">
                Now look at it from the outside: open the <Link className="underline" href="/public">Public view</Link> and try to read your numbers
                with another wallet, or run the <Link className="underline" href="/attack-lab">Attack lab</Link>.
              </p>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

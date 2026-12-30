'use client';

import { ArrowRight, Check, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { ConnectButton } from '@/components/connect-button';
import { Button, Card, Eyebrow, H1, cx } from '@/components/ui';
import { WalletSetup } from '@/components/wallet-setup';
import { useLoans, useMerchant, useOffers, useProofs, useTokenSetup } from '@/lib/hooks';
import { demoKey, isStarter, trackedLoan } from '@/lib/pilot';
import { ACCRUE } from '@/lib/config';
import { useTx } from '@/lib/use-tx';

/** A guided path through the whole product. Every tick is read from BNB Chain for the connected wallet. */
export default function DemoPage() {
  const tx = useTx();
  const setup = useTokenSetup(tx.address);
  const me = useMerchant(tx.address);
  const proofs = useProofs(tx.address);
  const loans = useLoans(tx.address,0);
  const offers = useOffers([2n]);
  const [mounted, setMounted] = useState(false);
  const [sim, setSim] = useState<{ busy: boolean; msg?: string; ok?: boolean }>({ busy: false });
  useEffect(() => setMounted(true), []);

  const starter = offers.data?.find(o => isStarter(o,ACCRUE) && o.lender.toLowerCase() !== tx.address?.toLowerCase());
  const minPayers = starter?.minPayers ?? 2;
  const myLoans = (loans.data ?? []).filter((l) => l.merchant.toLowerCase() === tx.address?.toLowerCase());
  const [selection,setSelection] = useState<{key:string;id:string|null}>();
  const key=demoKey(ACCRUE,tx.address??'');
  useEffect(()=>{try{setSelection({key,id:localStorage.getItem(key)})}catch{setSelection(undefined)}},[key]);
  const approved = starter && tx.address && selection?.key===key ? trackedLoan(myLoans,tx.address,selection.id) : undefined;
  const last = myLoans.find(l=>l.offerId===starter?.id);
  const steps = [
    {
      title: 'Initialize a test balance and grant permission',
      body: 'Free test USDC, shielded into confidential dollars by Zama. Then allow Accrue to move them for you.',
      done: !!setup.data?.isOperator && !!setup.data.balanceHandle && BigInt(setup.data.balanceHandle) !== 0n,
      href: undefined as string | undefined,
    },
    {
      title: 'Open your merchant desk',
      body: 'Register a business name. The name is public; everything you earn is not.',
      done: !!me.data?.registered,
      href: '/merchant',
    },
    {
      title: `Record submissions from ${minPayers} wallets`,
      body: 'Use the testnet simulator twice. This step counts submitting wallets. Only positive transfers qualify under the private check.',
      done: (me.data?.payerCount ?? 0) >= minPayers,
      progress: me.data?.registered
        ? (me.data?.payerCount ?? 0) >= minPayers
          ? `${me.data?.payerCount} wallets (${minPayers} needed)`
          : `${me.data?.payerCount ?? 0} of ${minPayers} wallets`
        : undefined,
      href: '/merchant',
    },
    {
      title: 'Prove your revenue without showing it',
      body: 'On your desk, create a proof for a landlord: “revenue ≥ $10”. The world sees yes or no, never the figure.',
      done: (proofs.data ?? []).some((p) => p.revealed && p.result && p.threshold >= 10000000n),
      href: '/merchant',
    },
    {
      title: 'Request an advance',
      body: 'Select Starter capital, request $5 and reveal the decision. A rejection or pending request leaves this step open.',
      done: !!approved,
      progress: approved ? 'Tracking advance #'+approved.id : starter?.active ? 'Offer #' + starter.id + ' · availability depends on private liquidity' : 'No active Starter capital offer. Use the recorded replay.',
      href: '/merchant',
    },
    {title:'Repay and settle',body:'Route later test sales through your checkout. Unseal the debt, then prove it is zero.',done:approved?.status === 'Repaid',href:'/merchant'},
    {title:'Check the lender claim',body:'On v2 the lender submits the claim. Only the lender can verify actual delivery and retry any outstanding credit.',done:!!approved?.lenderClaimed,href:'/public'},
  ];
  const next = steps.findIndex((s) => !s.done);

  async function simulate() {
    setSim({ busy: true });
    try {
      const r = await fetch('/api/simulate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ merchant: tx.address, paymentCount: me.data?.paymentCount }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? 'Simulator failed');
      setSim({ busy: false, ok: true, msg: `Simulator ${j.customer} submitted a transaction. Check the payment record.` });
      me.refetch();
    } catch (e) {
      setSim({ busy: false, ok: false, msg: (e as Error).message });
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <Link href="/judge" className="mb-3 block underline">Watch the loan replay without a wallet</Link>
      <Eyebrow>Guided demo · seven steps</Eyebrow>
      <H1 className="mt-3">Try the whole thing, start to finish.</H1>
      <p className="mt-4 max-w-2xl text-lg text-ink-2">
        Seven steps on BNB Chain testnet. This browser tracks your latest Starter request. The last step requires the demo lender. You need a little test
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
          {last && !approved && ['Active','Repaid'].includes(last.status) && selection?.key===key && selection.id!==String(last.id) &&
            <button className="mt-4 underline" onClick={()=>setSelection({key,id:String(last.id)})}>Resume existing advance #{String(last.id)}</button>}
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
                  {(i === 2 || (i === 5 && approved?.status === 'Active')) && !s.done && me.data?.registered && (
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <Button variant="gold" onClick={simulate} loading={sim.busy}>
                        <Sparkles className="size-4" /> Simulate a customer
                      </Button>
                      {sim.msg && <span className={cx('text-sm', sim.ok ? 'text-ok' : 'text-no')}>{sim.msg}</span>}
                    </div>
                  )}
                  {s.href && !s.done && i === next && i !== 2 && (
                    <Link href={s.href} className="mt-3 inline-flex items-center gap-1.5 font-medium underline decoration-gold decoration-2 underline-offset-4">
                      {s.href === '/public' ? 'Check public status' : 'Go to your desk'} <ArrowRight className="size-4" />
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ol>
          {next === -1 && (
            <Card className="mt-6">
              <p className="font-display text-2xl">All seven steps recorded.</p>
              <p className="mt-2 text-ink-2">
                The claim flag records processing. Only a lender receipt confirms delivery. open the <Link className="underline" href="/public">Public view</Link> and try to read your numbers
                with another wallet, or run the <Link className="underline" href="/attack-lab">Attack lab</Link>.
              </p>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

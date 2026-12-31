'use client';

import { Check, Copy, Plus, QrCode, Sparkles, Trash2, UserCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { isAddress, type Address } from 'viem';

import Planner from '@/components/planner';
import { DeskSections } from '@/components/desk-sections';
import { ConnectButton } from '@/components/connect-button';
import { LoanCard } from '@/components/loan-card';
import { PayQr } from '@/components/pay-qr';
import { PaymentHistory } from '@/components/payment-history';
import { RevenueProofs } from '@/components/revenue-proofs';
import { Sealed } from '@/components/sealed';
import { Badge, Button, Card, Empty, Eyebrow, Field, H1, H2, TextLink, TxStatus } from '@/components/ui';
import { WalletSetup } from '@/components/wallet-setup';
import { actions } from '@/lib/actions';
import { isStarter } from '@/lib/pilot';
import { ACCRUE, COOLDOWN_SECONDS, WINDOW_DAYS, money, short, toUnits } from '@/lib/config';
import { bps, useLoans, useMerchant, useOffers } from '@/lib/hooks';
import { useTx } from '@/lib/use-tx';

export default function MerchantPage() {
  const tx = useTx();
  const me = useMerchant(tx.address);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  if (!tx.address) {
    return (
      <Shell>
        <Card className="max-w-xl">
          <H2>Connect your business wallet</H2>
          <p className="mt-3 text-ink-2">Accrue runs on BSC testnet. You will need a little test BNB for gas — the dollars are free test tokens.</p>
          <div className="mt-6">
            <ConnectButton />
          </div>
        </Card>
      </Shell>
    );
  }
  if (me.isLoading || !me.data) return <Shell><Empty>Reading your merchant record from BNB Chain…</Empty></Shell>;
  if (!me.data.registered) return <Shell><Register /></Shell>;
  return <Desk key={tx.address} />;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <Eyebrow>Merchant desk</Eyebrow>
      <H1 className="mt-3 mb-8">Get paid and borrow against sales.</H1>
      {children}
    </div>
  );
}

function Register() {
  const tx = useTx();
  const [name, setName] = useState('');
  return (
    <Card className="max-w-xl">
      <H2>Register your business</H2>
      <p className="mt-2 text-ink-2">Your business name is public (customers need to know who they pay). Everything you earn is not.</p>
      <form
        className="mt-6 grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) actions.register(tx, name.trim());
        }}
      >
        <Field label="Business name" placeholder="Ada’s Bakery" maxLength={64} value={name} onChange={(e) => setName(e.target.value)} required />
        <Button variant="gold" type="submit">Register on BNB Chain</Button>
      </form>
      <TxStatus phase={tx.phase} hash={tx.hash} error={tx.error} />
    </Card>
  );
}

function Desk() {
  const tx = useTx();
  const me = useMerchant(tx.address).data!;
  const loans = useLoans(tx.address);
  const offers = useOffers();
  const myLoans = (loans.data ?? []).filter((l) => l.merchant.toLowerCase() === tx.address!.toLowerCase());
  const active = myLoans.find((l) => l.id === me.activeLoanId);
  const history = myLoans.filter((l) => l.id !== me.activeLoanId);
  const offerById = useMemo(() => new Map((offers.data ?? []).map((o) => [o.id, o])), [offers.data]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Eyebrow>Merchant desk · {short(tx.address)}</Eyebrow>
          <H1 className="mt-3">{me.name}</H1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge>{me.payerCount} submitting wallets · lifetime</Badge>
          <Badge>{me.paymentCount} {me.paymentCount === 1 ? "payment" : "payments"}</Badge>
          <Badge tone="ok">{me.completedLoans} {me.completedLoans === 1 ? "advance" : "advances"} repaid</Badge>
        </div>
      </div>

      <DeskSections initial={location.hash === '#financing' || new URLSearchParams(location.search).has('offer') ? 'Financing' : 'Overview'} panels={{
        Overview: <>
          <p className="mb-5 text-sm text-muted">Testnet receipts include simulated payments. They do not verify commercial sales.</p>
          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <Card tone="sealed" className="relative overflow-hidden">
              <div className="absolute -right-16 -top-16 size-56 rounded-full bg-gold/10 blur-2xl" aria-hidden />
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#9c9583]">Revenue at last update · last {WINDOW_DAYS} days</p>
              <div className="mt-3 [&_.text-muted]:text-[#9c9583] [&_.text-ink-2]:text-[#e8e1cf] [&_.bg-card]:bg-white/5 [&_.border-line]:border-white/15 [&_button]:text-[#f5f0e2]">
                <Sealed handle={me.rolling} size="lg" who="you and recipients of this snapshot" autoHint="Encrypted on-chain. Unsealing asks your wallet to sign a read permit — no gas." />
              </div>
              <div className="mt-6 grid grid-cols-2 gap-4 border-t border-white/10 pt-5 [&_.text-muted]:text-[#9c9583] [&_.text-ink-2]:text-[#e8e1cf] [&_.bg-card]:bg-white/5 [&_.border-line]:border-white/15 [&_button]:text-[#f5f0e2]">
                <Sealed handle={me.lifetime} label="Lifetime revenue" size="sm" who="only you on v2" />
                <RefreshWindow />
              </div>
            </Card>
            <WalletSetup suggested={500} compact />
          </div>
          <details className="mt-6 rounded-2xl border border-line p-5">
            <summary className="cursor-pointer font-medium">Revenue proofs and auditor access</summary>
            <div className="mt-5 grid gap-5">
              <RevenueProofs merchant={tx.address!} />
              <Auditors auditors={me.auditors} />
              <TextLink href="/auditor">Open auditor view</TextLink>
            </div>
          </details>
        </>,
        Payments: <>
          <PayLink name={me.name} paymentCount={me.paymentCount} />
          <section className="mt-12">
            <PaymentHistory merchant={tx.address!} />
          </section>
        </>,
        Financing: <>
          <H2>Working capital</H2>
          <details className="my-5 rounded-2xl border border-line p-5">
            <summary className="cursor-pointer font-medium">Estimate repayments</summary>
            <Planner embedded />
          </details>
          {active ? (
            <div className="mt-5">
              <LoanCard loan={active} offer={offerById.get(active.offerId)} role="merchant" />
            </div>
          ) : (
            <RequestAdvance payerCount={me.payerCount} lastApplicationAt={me.lastApplicationAt} />
          )}
          {history.length > 0 && (
            <section className="mt-12">
              <H2>Past advances</H2>
              <div className="mt-5 grid gap-4">
                {history.map((l) => (
                  <LoanCard key={l.id.toString()} loan={l} offer={offerById.get(l.offerId)} role="merchant" />
                ))}
              </div>
            </section>
          )}
        </>,
      }} />
    </div>
  );
}

function RefreshWindow() {
  const tx = useTx();
  return (
    <div>
      <p className="mb-1 text-xs font-medium uppercase tracking-wider text-muted">Window</p>
      <button onClick={() => actions.refresh(tx, tx.address!)} className="text-left text-sm underline decoration-gold underline-offset-4">
        Expire sales older than {WINDOW_DAYS} days
      </button>
      {tx.phase !== 'idle' && <p className="mt-1 text-xs text-[#9c9583]">{tx.phase === 'error' ? tx.error : tx.phase}</p>}
    </div>
  );
}

function PayLink({ name, paymentCount }: { name: string; paymentCount:number }) {
  const tx = useTx();
  const [qr, setQr] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sim, setSim] = useState<{ state: 'idle' | 'busy' | 'ok' | 'err'; msg?: string; hash?: string }>({ state: 'idle' });
  const link = typeof window !== 'undefined' ? `${location.origin}/pay/${tx.address}` : '';

  async function simulate() {
    setSim({ state: 'busy' });
    try {
      const r = await fetch('/api/simulate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ merchant: tx.address, paymentCount }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? 'Simulator failed');
      setSim({ state: 'ok', msg: `Simulator ${j.customer ?? ''} submitted a transaction. Verify the receipt.`, hash: j.hash });
    } catch (e) {
      setSim({ state: 'err', msg: (e as Error).message });
    }
  }

  return (
    <Card>
      <Eyebrow>Get paid</Eyebrow>
      <p className="mt-2 text-ink-2">Share your checkout link. Customers pay in confidential dollars; the amount is encrypted in their browser.</p>
      <div className="mt-4 flex items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2">
        <span className="min-w-0 flex-1 truncate font-mono text-xs">{link}</span>
        <button
          className="focus-ring rounded-md p-1.5 hover:bg-paper-2"
          aria-label="Copy checkout link"
          onClick={() => navigator.clipboard.writeText(link).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1500)))}
        >
          {copied ? <Check className="size-4 text-ok" /> : <Copy className="size-4" />}
        </button>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={link} className="focus-ring inline-flex items-center gap-2 rounded-full border border-line bg-card px-4 py-2.5 text-sm font-medium hover:border-ink/40">
          Open checkout
        </a>
        <Button variant="ghost" onClick={simulate} loading={sim.state === 'busy'}>
          <Sparkles className="size-4" /> Simulate a customer
        </Button>
        <Button variant="ghost" onClick={() => setQr(!qr)}>
          <QrCode className="size-4" /> {qr ? 'Hide QR' : 'QR code'}
        </Button>
      </div>
      {qr && link && <PayQr link={link} name={name} />}
      {sim.state !== 'idle' && sim.state !== 'busy' && (
        <p className={`mt-3 text-sm ${sim.state === 'ok' ? 'text-ok' : 'text-no'}`}>
          {sim.msg}{' '}
          {sim.hash && (
            <a className="underline" href={`https://testnet.bscscan.com/tx/${sim.hash}`} target="_blank" rel="noreferrer">
              view tx
            </a>
          )}
        </p>
      )}
      <p className="mt-3 text-xs text-muted">Simulated customers are three server wallets taking turns. Each sends a real encrypted payment of a disclosed test amount ($12, $18 or $30). Verify actual movement on the receipt.</p>
    </Card>
  );
}

function RequestAdvance({ payerCount, lastApplicationAt }: { payerCount: number; lastApplicationAt: number }) {
  const tx = useTx();
  const offers = useOffers();
  const [pick, setPick] = useState<bigint>();
  const [amount, setAmount] = useState('');
  useEffect(()=>{
    const selected = new URLSearchParams(location.search).get('offer');
    if(selected && /^\d{1,20}$/.test(selected)) setPick(BigInt(selected));
    setAmount('');
    try {
      const draft = sessionStorage.getItem('plan:'+ACCRUE+':'+tx.address+':'+selected);
      if(draft && selected) { setAmount(draft); sessionStorage.removeItem('plan:'+ACCRUE+':'+tx.address+':'+selected); }
    } catch { /* optional handoff */ }
  },[tx.address]);
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(id);
  }, []);
  const open = (offers.data ?? []).filter((o) => o.active && o.lender.toLowerCase() !== tx.address?.toLowerCase());
  const chosen = pick ? open.find(o=>o.id===pick) : open.find(o=>isStarter(o,ACCRUE)) ?? open[0];
  const wait = lastApplicationAt ? lastApplicationAt + COOLDOWN_SECONDS - now : 0;

  if (!offers.data) return <Empty>Loading lender offers…</Empty>;
  if (open.length === 0) return <Empty>No open lender offers yet. <TextLink href="/lender">Post one as a lender</TextLink> to try the full flow.</Empty>;

  return (
    <div className="mt-5 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
      <div className="grid gap-3">
        {open.map((o) => {

          return (
            <button
              key={o.id.toString()}
              onClick={() => { setPick(o.id); setAmount(''); }}
              className={`focus-ring rounded-2xl border p-5 text-left transition ${chosen?.id === o.id ? 'border-gold bg-gold-soft' : 'border-line bg-card hover:border-ink/30'}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-display text-xl">{o.label || `Offer #${o.id}`}</p>
                <span className="font-mono text-xs text-muted">#{o.id.toString()} · lender {short(o.lender)}</span>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
                <Term k="Advance up to" v={`${(o.advanceBps / 10_000).toLocaleString()}× 30-day revenue`} />
                <Term k="Cap" v={money(o.maxAdvance, { cents: false })} />
                <Term k="Repays from" v={`${bps(o.repayBps)} of each sale`} />
                <Term k="Flat fee" v={bps(o.feeBps)} />
                <Term k="Needs revenue ≥" v={`${money(o.minRevenue, { cents: false })} (checked encrypted)`} />
                <Term k="Funded wallets" v={o.minPayers + ' lifetime · private check'} />
                <Term k="Term" v={o.termDays + ' days'} />
              </dl>
            </button>
          );
        })}
      </div>
      <Card>
        <Eyebrow>Request an advance</Eyebrow>
        {chosen && <a className="underline" onClick={()=>{try{sessionStorage.setItem('plan:'+ACCRUE+':'+tx.address+':'+chosen.id,amount)}catch{}}} href={'/planner?offer='+chosen.id}>Check repayment fit for this offer</a>}
        <p className="mt-2 text-sm text-ink-2">
          Your amount is encrypted before it leaves this page. If it’s over your limit, an encrypted zero is sent and the public only sees “not approved”.
        </p>
        <form
          className="mt-5 grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (chosen && amount) actions.requestAdvance(tx, chosen.id, toUnits(amount));
          }}
        >
          <Field label="How much do you need?" prefix="$" type="number" min="1" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          <Button variant="gold" type="submit" disabled={!chosen || wait > 0 || payerCount < (chosen?.minPayers ?? 0)}>
            {wait > 0 ? `Cooldown ${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, '0')}` : `Request from offer #${chosen?.id ?? ''}`}
          </Button>
        </form>

        <TxStatus phase={tx.phase} hash={tx.hash} error={tx.error} />
      </Card>
    </div>
  );
}

function Term({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{k}</dt>
      <dd className="font-medium">{v}</dd>
    </div>
  );
}

function Auditors({ auditors }: { auditors: readonly Address[] }) {
  const tx = useTx();
  const [addr, setAddr] = useState('');
  return (
    <Card>
      <div className="flex items-center gap-2">
        <UserCheck className="size-5 text-info" aria-hidden />
        <Eyebrow>Auditors</Eyebrow>
      </div>
      <p className="mt-2 text-sm text-ink-2">
        Share the current rolling total once. Re-enter an address to update its snapshot. Earlier grants remain readable after removal. Repeated snapshots can reveal individual changes.
      </p>
      <ul className="mt-4 grid gap-2">
        {auditors.length === 0 && <li className="text-sm text-muted">No auditors yet.</li>}
        {auditors.map((a) => (
          <li key={a} className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-line px-3 py-2">
            <span className="min-w-0 truncate font-mono text-xs">{a}</span>
            <button className="focus-ring rounded-md p-1.5 text-no hover:bg-no-soft" aria-label={`Revoke ${a}`} onClick={() => actions.revokeAuditor(tx, a)}>
              <Trash2 className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (isAddress(addr)) actions.grantAuditor(tx, addr as Address).then(() => setAddr(''));
        }}
      >
        <input
          value={addr}
          onChange={(e) => setAddr(e.target.value)}
          placeholder="0x… auditor address"
          className="min-w-0 flex-1 rounded-xl border border-line bg-paper px-3 font-mono text-xs outline-none focus:border-gold"
        />
        <Button variant="ghost" type="submit" disabled={!isAddress(addr)}>
          <Plus className="size-4" /> Share snapshot
        </Button>
      </form>
      <TxStatus phase={tx.phase} hash={tx.hash} error={tx.error} />
    </Card>
  );
}

'use client';

import { Pause, Play } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { DeskSections } from '@/components/desk-sections';
import { ConnectButton } from '@/components/connect-button';
import { LoanCard } from '@/components/loan-card';
import { Sealed } from '@/components/sealed';
import { Badge, Button, Card, Empty, Eyebrow, Field, H1, H2, TxStatus } from '@/components/ui';
import { WalletSetup } from '@/components/wallet-setup';
import { actions } from '@/lib/actions';
import { money, short, toUnits } from '@/lib/config';
import { bps, useLoans, useOffers, type Offer } from '@/lib/hooks';
import { useTx } from '@/lib/use-tx';

export default function LenderPage() {
  const tx = useTx();
  const offers = useOffers();
  const loans = useLoans();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const mine = (offers.data ?? []).filter((o) => o.lender.toLowerCase() === tx.address?.toLowerCase());
  const mineIds = useMemo(() => new Set(mine.map((o) => o.id)), [mine]);
  const offerById = useMemo(() => new Map((offers.data ?? []).map((o) => [o.id, o])), [offers.data]);
  const myLoans = (loans.data ?? []).filter((l) => mineIds.has(l.offerId));

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <Eyebrow>Lender desk{tx.address ? ` · ${short(tx.address)}` : ''}</Eyebrow>
      <H1 className="mt-3">{mounted && tx.address ? 'Your portfolio' : 'Fund business advances'}</H1>
      <p className="mt-4 max-w-2xl text-lg text-ink-2">
        Set your terms and track repayments without seeing individual sales.
      </p>

      {!mounted ? null : !tx.address ? (
        <Card className="mt-8 max-w-xl">
          <H2>Connect a lender wallet</H2>
          <div className="mt-5">
            <ConnectButton />
          </div>
        </Card>
      ) : (
        <DeskSections key={tx.address} panels={{
          Overview: <>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(['Pending','Active','Repaid','Defaulted'] as const).map(status=><Card key={status}><Eyebrow>{status}</Eyebrow><p className="mt-1 font-display text-3xl">{loans.data && offers.data ? myLoans.filter(l=>l.status===status).length : '…'}</p></Card>)}
            </div>
            <p className="mt-3 text-sm text-muted">A processed claim can leave a balance to recover. Check your remaining payout under wallet setup.</p>
            <div className="mt-6"><WalletSetup suggested={2000} compact /></div>
          </>,
          Offers: <>
            <CreateOffer />
            <section className="mt-12">
              <H2>Your offers</H2>
              <div className="mt-5 grid gap-4 md:grid-cols-2">
                {mine.length === 0 && <Empty>No offers yet. Publish one above.</Empty>}
                {mine.map((o) => (
                  <OfferCard key={o.id.toString()} offer={o} />
                ))}
              </div>
            </section>
          </>,
          Loans: <>
            <H2>Advances on your offers</H2>
            <div className="mt-5 grid gap-4">
              {myLoans.length === 0 && <Empty>No merchant has drawn on your offers yet.</Empty>}
              {myLoans.map((l) => (
                <LoanCard key={l.id.toString()} loan={l} offer={offerById.get(l.offerId)} role="lender" />
              ))}
            </div>
          </>,
        }} />
      )}
    </div>
  );
}

function CreateOffer() {
  const tx = useTx();
  const [f, setF] = useState({ label: 'Working capital', ratio: '1', share: '20', fee: '8', payers: '2', term: '90', minRev: '250', cap: '1000' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Card>
      <Eyebrow>Publish an offer</Eyebrow>
      <form
        className="mt-4 grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          actions.createOffer(tx, {
            label: f.label,
            advanceBps: Math.round(Number(f.ratio) * 10_000),
            repayBps: Math.round(Number(f.share) * 100),
            feeBps: Math.round(Number(f.fee) * 100),
            minPayers: Number(f.payers),
            termDays: Number(f.term),
            minRevenue: toUnits(f.minRev),
            maxAdvance: toUnits(f.cap),
          });
        }}
      >
        <div className="sm:col-span-2">
          <Field label="Name" value={f.label} onChange={set('label')} maxLength={64} />
        </div>
        <Field label="Advance up to (× 30-day revenue)" type="number" step="0.05" min="0.05" max="2" value={f.ratio} onChange={set('ratio')} />
        <Field label="Cap per advance" prefix="$" type="number" min="1" value={f.cap} onChange={set('cap')} />
        <Field label="Share of each sale that repays" type="number" min="1" max="50" value={f.share} onChange={set('share')} hint="1–50%" />
        <Field label="Flat fee" type="number" min="0" max="50" step="0.5" value={f.fee} onChange={set('fee')} hint="% of the advance" />
        <Field label="Minimum 30-day revenue" prefix="$" type="number" min="0" value={f.minRev} onChange={set('minRev')} hint="Checked on ciphertext. You never see the real figure." />
        <Field label="Minimum funded wallets" type="number" min="0" value={f.payers} onChange={set('payers')} hint="Private check of lifetime wallets with a positive transfer. Wallets are not verified buyers." />
        <Field label="Term (days)" type="number" min="1" value={f.term} onChange={set('term')} hint="After maturity, verify the current debt before closing." />
        <div className="flex items-end">
          <Button variant="gold" type="submit" className="w-full">Publish offer</Button>
        </div>
      </form>
      <TxStatus phase={tx.phase} hash={tx.hash} error={tx.error} />
    </Card>
  );
}

function OfferCard({ offer }: { offer: Offer }) {
  const tx = useTx();
  const [fund, setFund] = useState('');
  const [wd, setWd] = useState('');
  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-display text-2xl">{offer.label || `Offer #${offer.id}`}</p>
          <p className="mt-1 text-sm text-muted">
            #{offer.id.toString()} · {(offer.advanceBps / 10_000).toLocaleString()}× revenue · cap {money(offer.maxAdvance, { cents: false })} ·{' '}
            {bps(offer.repayBps)} of sales · {bps(offer.feeBps)} fee · ≥{offer.minPayers} funded wallets · ≥{money(offer.minRevenue, { cents: false })}/30d ·{' '}
            {offer.termDays}d
          </p>
        </div>
        <Badge tone={offer.active ? 'ok' : 'neutral'}>{offer.active ? 'Open' : 'Paused'}</Badge>
      </div>
      <div className="mt-5">
        <Sealed handle={offer.liquidity} label="Liquidity available" who="only you, the lender" />
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (fund) actions.fundOffer(tx, offer.id, toUnits(fund)).then(() => setFund(''));
          }}
        >
          <Field label="Add funds" prefix="$" type="number" min="1" value={fund} onChange={(e) => setFund(e.target.value)} />
          <Button variant="ink" type="submit" disabled={!fund}>Fund</Button>
        </form>
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (wd) actions.withdraw(tx, offer.id, toUnits(wd)).then(() => setWd(''));
          }}
        >
          <Field label="Withdraw" prefix="$" type="number" min="1" value={wd} onChange={(e) => setWd(e.target.value)} />
          <Button variant="ghost" type="submit" disabled={!wd}>Withdraw</Button>
        </form>
      </div>
      <Button variant="ghost" className="mt-4" onClick={() => actions.setActive(tx, offer.id, !offer.active)}>
        {offer.active ? <Pause className="size-4" /> : <Play className="size-4" />} {offer.active ? 'Pause offer' : 'Resume offer'}
      </Button>
      <TxStatus phase={tx.phase} hash={tx.hash} error={tx.error} />
    </Card>
  );
}

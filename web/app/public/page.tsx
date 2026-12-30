'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Lock } from 'lucide-react';
import { decodeEventLog, type Hex } from 'viem';
import { usePublicClient } from 'wagmi';

import { LoanCard } from '@/components/loan-card';
import { Badge, Card, Empty, Eyebrow, H1, H2 } from '@/components/ui';
import { fetchActivityLogs } from '@/lib/accrue-client';
import { chain, money, short, txUrl } from '@/lib/config';
import { accrueAbi } from '@/lib/generated';
import { LiveLenses } from '@/components/live-lenses';
import { useLoans, useMerchants, useOffers } from '@/lib/hooks';

type Row = { name: string; hash: Hex; block: bigint; text: React.ReactNode; sealed?: Hex };

export default function PublicPage() {
  const client = usePublicClient({ chainId: chain.id })!;
  const merchants = useMerchants();
  const [page,setPage]=useState(0);
  const loans = useLoans(undefined,page);
  const offers = useOffers(loans.data?.map(l=>l.offerId)??[]);
  const offerById = new Map((offers.data ?? []).map((o) => [o.id, o]));
  const feed = useQuery({
    queryKey: ['feed'],
    refetchInterval: 15_000,
    queryFn: async () => {
      const logs = await fetchActivityLogs(client);
      const rows: Row[] = [];
      for (const log of logs) {
        try {
          const ev = decodeEventLog({ abi: accrueAbi, data: log.data, topics: log.topics });
          const a = ev.args as Record<string, unknown>;
          const base = { name: ev.eventName, hash: log.transactionHash as Hex, block: log.blockNumber! };
          switch (ev.eventName) {
            case 'MerchantRegistered':
              rows.push({ ...base, text: <>Merchant <b>{String(a.name)}</b> registered</> });
              break;
            case 'PaymentReceived':
              rows.push({ ...base, text: <>{short(a.payer as string)} submitted a payment to {short(a.merchant as string)}{a.firstTimePayer ? ' (first submission)' : ''}</>, sealed: a.amount as Hex });
              break;
            case 'OfferCreated':
              rows.push({ ...base, text: <>Lender {short(a.lender as string)} published offer #{String(a.offerId)} “{String(a.label)}”</> });
              break;
            case 'OfferFunded':
              rows.push({ ...base, text: <>Offer #{String(a.offerId)} funded</>, sealed: a.amount as Hex });
              break;
            case 'AdvanceRequested':
              rows.push({ ...base, text: <>{short(a.merchant as string)} asked offer #{String(a.offerId)} for an advance (#{String(a.loanId)})</> });
              break;
            case 'DecisionRevealed':
              rows.push({ ...base, text: <>Advance #{String(a.loanId)}: <b className={a.approved ? 'text-ok' : 'text-no'}>{a.approved ? 'approved' : 'not approved'}</b> · KMS-verified bit</> });
              break;
            case 'RepaymentAccrued':
              rows.push({ ...base, text: <>Repayment moved to escrow for advance #{String(a.loanId)}</>, sealed: a.amount as Hex });
              break;
            case 'MilestoneRevealed':
              rows.push({ ...base, text: <>Advance #{String(a.loanId)}: ≥{Number(a.pct) / 100}% repaid? <b>{a.reached ? 'yes' : 'not yet'}</b></> });
              break;
            case 'LoanRepaid':
              rows.push({ ...base, text: <>Advance #{String(a.loanId)} <b className="text-ok">repaid in full</b> · KMS-verified</> });
              break;
            case 'LoanDefaulted':
              rows.push({ ...base, text: <>Advance #{String(a.loanId)} marked defaulted</> });
              break;
            case 'RepaymentsClaimed':
              rows.push({ ...base, text: <>Lender claimed repayments of advance #{String(a.loanId)}</>, sealed: a.amount as Hex });
              break;
            case 'AuditorGranted':
              rows.push({ ...base, text: <>{short(a.merchant as string)} granted an auditor read access</> });
              break;
            case 'ProofRequested':
              rows.push({
                ...base,
                text: (
                  <>
                    {short(a.merchant as string)} asked to prove 30-day revenue ≥ {money(a.threshold as bigint, { cents: false })} ({String(a.purpose)}){' '}
                    <a className="underline" href={`/proof/${String(a.proofId)}`}>proof #{String(a.proofId)}</a>
                  </>
                ),
              });
              break;
            case 'ProofRevealed':
              rows.push({
                ...base,
                text: (
                  <>
                    <a className="underline" href={`/proof/${String(a.proofId)}`}>Proof #{String(a.proofId)}</a>:{' '}
                    <b className={a.result ? 'text-ok' : 'text-no'}>{a.result ? 'yes' : 'no'}</b> · KMS-verified bit
                  </>
                ),
              });
              break;
            default:
              break;
          }
        } catch {}
      }
      return rows.reverse();
    },
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <Eyebrow>Public view · anyone, no wallet needed</Eyebrow>
      <H1 className="mt-3">This is everything a stranger can learn.</H1>
      <p className="mt-4 max-w-2xl text-lg text-ink-2">
        Addresses, timing, wallet counts and single-bit answers. Every amount is a ciphertext handle — try to unseal one with any wallet that isn’t
        on its access list.
      </p>

      <section className="mt-10">
        <LiveLenses />
      </section>

      <section className="mt-12">
        <H2>Merchants</H2>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(merchants.data ?? []).map((m) => (
            <Card key={m.address} className="p-4 sm:p-5">
              <p className="font-display text-xl">{m.name}</p>
              <p className="font-mono text-xs text-muted">{short(m.address, 6)}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge>{m.payerCount} submitting wallets</Badge>
                <Badge>{m.paymentCount} payments</Badge>
                <Badge tone="gold"><Lock className="size-3" /> revenue sealed</Badge>
              </div>
            </Card>
          ))}
          {merchants.data?.length === 0 && <Empty>No merchants yet.</Empty>}
        </div>
      </section>

      <section className="mt-12 grid gap-8 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <H2>Live ledger</H2>
          <Card className="mt-5 p-0 sm:p-0">
            <ul className="divide-y divide-line">
              {feed.isLoading && <li className="px-5 py-6 text-sm text-muted">Reading Accrue events from BSC testnet…</li>}
              {feed.data?.length === 0 && <li className="px-5 py-6 text-sm text-muted">No events yet.</li>}
              {feed.data?.slice(0, 60).map((r, i) => (
                <li key={`${r.hash}-${i}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                  <span className="min-w-0">{r.text}</span>
                  <span className="flex items-center gap-2">
                    {r.sealed && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-sealed px-1.5 py-0.5 font-mono text-[10px]">
                        <Lock className="size-3 text-gold" />
                        <span className="cipher">{r.sealed.slice(0, 10)}…</span>
                      </span>
                    )}
                    <a href={txUrl(r.hash)} target="_blank" rel="noreferrer" className="text-muted hover:text-ink" aria-label="Open on BscScan">
                      <ExternalLink className="size-3.5" />
                    </a>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
        <div>
          <H2>Advances</H2>
          <div className="mt-3 flex gap-4 text-sm">
            <button className="underline disabled:opacity-40" disabled={!page} onClick={()=>setPage(page-1)}>Newer</button>
            <span>Page {page+1}</span>
            <button className="underline disabled:opacity-40" disabled={!loans.data?.length || loans.data.at(-1)?.id===1n} onClick={()=>setPage(page+1)}>Older</button>
          </div>
          <div className="mt-5 grid gap-4">
            {(loans.data ?? []).slice(0, 8).map((l) => (
              <LoanCard key={l.id.toString()} loan={l} offer={offerById.get(l.offerId)} role="public" />
            ))}
            {loans.data?.length === 0 && <Empty>No advances yet.</Empty>}
          </div>
        </div>
      </section>
    </div>
  );
}

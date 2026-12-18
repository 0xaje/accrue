'use client';

import { ExternalLink } from 'lucide-react';
import { useState } from 'react';

import { actions, readLoanHandle } from '@/lib/actions';
import { addrUrl, money, short, toUnits } from '@/lib/config';
import { MILESTONES, bps, type Loan, type Offer } from '@/lib/hooks';
import { useTx } from '@/lib/use-tx';

import { Sealed } from './sealed';
import { Badge, Button, Card, Field, TxStatus } from './ui';

export function StatusBadge({ status }: { status: Loan['status'] }) {
  const tone = { None: 'neutral', Pending: 'gold', Active: 'info', Rejected: 'no', Repaid: 'ok', Defaulted: 'no' } as const;
  const text = { None: '—', Pending: 'Decided under FHE · awaiting reveal', Active: 'Active · repaying', Rejected: 'Not approved', Repaid: 'Repaid', Defaulted: 'Defaulted' };
  return <Badge tone={tone[status]}>{text[status]}</Badge>;
}

export function Milestones({ reached }: { reached: number }) {
  return (
    <div className="flex gap-1.5" aria-label="Repayment milestones proven">
      {MILESTONES.map((m) => (
        <span
          key={m.pct}
          className={`rounded-md border px-1.5 py-0.5 font-mono text-[11px] ${reached & m.bit ? 'border-ok/40 bg-ok-soft text-ok' : 'border-line text-muted'}`}
        >
          ≥{m.label}
        </span>
      ))}
    </div>
  );
}

/** One advance, as the given role sees it. All buttons trigger real transactions. */
export function LoanCard({ loan, offer, role }: { loan: Loan; offer?: Offer; role: 'merchant' | 'lender' | 'public' }) {
  const tx = useTx();
  const [repay, setRepay] = useState('');
  const [answer, setAnswer] = useState<{ yes: boolean; text: string }>();
  const termEnds = offer ? loan.openedAt + offer.termDays * 86_400 : 0;
  const termOver = termEnds > 0 && Date.now() / 1000 >= termEnds;

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-display text-2xl">Advance #{loan.id.toString()}</p>
          <p className="mt-1 text-sm text-muted">
            {role !== 'merchant' && (
              <>
                Merchant{' '}
                <a className="font-mono underline" href={addrUrl(loan.merchant)} target="_blank" rel="noreferrer">
                  {short(loan.merchant)}
                </a>{' '}
                ·{' '}
              </>
            )}
            Offer #{loan.offerId.toString()}
            {offer && <> · {bps(offer.repayBps)} of sales · {bps(offer.feeBps)} fee</>} · opened {new Date(loan.openedAt * 1000).toLocaleString()}
          </p>
        </div>
        <StatusBadge status={loan.status} />
      </div>

      {role !== 'public' && loan.status !== 'Rejected' && (
        <div className="mt-5 grid gap-5 sm:grid-cols-3">
          <Sealed handle={loan.principal} label="Advance received" who={role === 'merchant' ? 'you and your lender' : 'you and the merchant'} />
          <Sealed handle={loan.owed} label="Still owed" who={role === 'merchant' ? 'you and your lender' : 'you and the merchant'} />
          {role === 'merchant' ? (
            <Sealed handle={loan.escrow} label="Repaid so far (escrow)" who="only you" autoHint="Only you can read this, so a lender can't rebuild your sales from it." />
          ) : (
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wider text-muted">Progress (public bits)</p>
              <Milestones reached={loan.milestonesReached} />
            </div>
          )}
        </div>
      )}
      {role === 'public' && (
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <Sealed handle={loan.principal} label="Advance" who="the merchant and the lender only" />
          <Sealed handle={loan.owed} label="Owed" who="the merchant and the lender only" />
          <div>
            <p className="mb-1 text-xs font-medium uppercase tracking-wider text-muted">Progress (public bits)</p>
            <Milestones reached={loan.milestonesReached} />
          </div>
        </div>
      )}
      {loan.status === 'Rejected' && (
        <p className="mt-4 text-sm text-ink-2">
          The encrypted checks failed, so an encrypted <strong>zero</strong> was sent. Nobody learned why — not even the lender.
        </p>
      )}

      <div className="mt-5 flex flex-wrap gap-2">
        {loan.status === 'Pending' && (
          <Button variant="gold" onClick={() => actions.revealDecision(tx, loan.id, loan.approved)}>
            Reveal decision (1 bit)
          </Button>
        )}
        {role === 'merchant' && loan.status === 'Active' && (
          <Button
            variant="ink"
            onClick={async () => {
              setAnswer(undefined);
              const yes = await actions.settle(tx, loan.id, () => readLoanHandle(tx, loan.id, 5));
              if (yes !== undefined)
                setAnswer({ yes, text: yes ? 'Verified: fully repaid. The advance is closed.' : 'Verified answer: not fully repaid yet. Nothing else was revealed.' });
            }}
          >
            Prove it’s repaid
          </Button>
        )}
        {role === 'lender' && loan.status === 'Active' &&
          MILESTONES.filter((m) => !(loan.milestonesReached & m.bit)).map((m) => (
            <Button
              key={m.pct}
              variant="ghost"
              onClick={async () => {
                setAnswer(undefined);
                const yes = await actions.milestone(tx, loan.id, m.pct, () => readLoanHandle(tx, loan.id, 6));
                if (yes !== undefined)
                  setAnswer({ yes, text: yes ? `Verified: at least ${m.label} is repaid.` : `Verified answer: not yet ${m.label} repaid. Ask again after more sales.` });
              }}
            >
              Ask: ≥{m.label} repaid?
            </Button>
          ))}
        {role === 'lender' && loan.status === 'Active' && termOver && (
          <Button variant="danger" onClick={() => actions.markDefault(tx, loan.id)}>
            Mark defaulted
          </Button>
        )}
        {role === 'lender' && (loan.status === 'Repaid' || loan.status === 'Defaulted') && !loan.lenderClaimed && (
          <Button variant="gold" onClick={() => actions.claim(tx, loan.id)}>
            Claim repayments
          </Button>
        )}
        {role === 'lender' && loan.lenderClaimed && <Badge tone="ok">Repayments claimed</Badge>}
        {role === 'public' && loan.status === 'Pending' && <span className="self-center text-xs text-muted">Anyone can submit the reveal — it is checked against Zama KMS signatures.</span>}
      </div>

      {answer && (
        <p className={`mt-3 rounded-xl border px-3.5 py-2.5 text-sm font-medium ${answer.yes ? 'border-ok/30 bg-ok-soft text-ok' : 'border-line bg-paper-2 text-ink'}`}>
          {answer.text} <span className="font-normal text-muted">Signed by the Zama KMS, checked on-chain.</span>
        </p>
      )}

      {role === 'merchant' && loan.status === 'Active' && offer && (
        <p className={`mt-4 rounded-xl border px-3.5 py-2.5 text-sm ${termOver ? 'border-no/30 bg-paper-2 text-no' : 'border-line bg-paper-2 text-ink-2'}`}>
          {termOver ? 'The term has ended. ' : `Term ends ${new Date(termEnds * 1000).toLocaleDateString()}. `}
          Once you owe $0, press <strong>Prove it’s repaid</strong>
          {termOver ? ' now' : ' before that date'}: after the term, the lender can close any advance that hasn’t been proven repaid as
          defaulted, even if the money was paid.
        </p>
      )}
      {role === 'merchant' && loan.status === 'Active' && (
        <div className="mt-5 grid gap-3 border-t border-line pt-5 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Repay early" prefix="$" type="number" min="0" value={repay} onChange={(e) => setRepay(e.target.value)} hint="Encrypted. Capped at what you owe, so overpaying is impossible." />
          <Button variant="ghost" disabled={!repay} onClick={() => actions.repayEarly(tx, loan.id, toUnits(repay))}>
            Repay {repay ? money(toUnits(repay)) : ''}
          </Button>
        </div>
      )}
      {role === 'lender' && loan.status === 'Active' && offer && (
        <p className="mt-4 text-xs text-muted">
          Term ends {new Date(termEnds * 1000).toLocaleDateString()}. Per-sale repayments collect in escrow; you claim them once at the end. Mark
          an advance defaulted only if it is really unpaid: the merchant can still prove repayment until you do.{' '}
          <a className="inline-flex items-center gap-0.5 underline" href={addrUrl(loan.merchant)} target="_blank" rel="noreferrer">
            merchant on BscScan <ExternalLink className="size-3" />
          </a>
        </p>
      )}
      <TxStatus phase={tx.phase} hash={tx.hash} error={tx.error} />
    </Card>
  );
}

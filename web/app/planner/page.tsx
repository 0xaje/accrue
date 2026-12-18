'use client';

import { useMemo, useState } from 'react';

import { Badge, Card, Eyebrow, Field, H1, TextLink } from '@/components/ui';
import { money } from '@/lib/config';

/** Client-side simulation only. Nothing here touches the chain. */
export default function PlannerPage() {
  const [daily, setDaily] = useState('60');
  const [ask, setAsk] = useState('400');
  const [ratio, setRatio] = useState('1');
  const [share, setShare] = useState('20');
  const [fee, setFee] = useState('8');
  const [cap, setCap] = useState('1000');

  const p = useMemo(() => {
    const d = Math.max(0, Number(daily));
    const revenue30 = d * 30;
    const limit = Math.min(revenue30 * Number(ratio), Number(cap));
    const approved = Number(ask) > 0 && Number(ask) <= limit;
    const owed = approved ? Number(ask) * (1 + Number(fee) / 100) : 0;
    const perDay = (d * Number(share)) / 100;
    const days = perDay > 0 ? Math.ceil(owed / perDay) : Infinity;
    const curve = Array.from({ length: Math.min(Number.isFinite(days) ? days + 1 : 0, 365) }, (_, i) => Math.max(0, owed - perDay * i));
    return { revenue30, limit, approved, owed, perDay, days, curve, keep: d - perDay };
  }, [daily, ask, ratio, share, fee, cap]);

  const W = 560, H = 160;
  const path = p.curve.length > 1
    ? p.curve.map((v, i) => `${i === 0 ? 'M' : 'L'}${((i / (p.curve.length - 1)) * W).toFixed(1)},${(H - (v / (p.owed || 1)) * H).toFixed(1)}`).join(' ')
    : '';

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <Eyebrow>Advance planner</Eyebrow>
      <H1 className="mt-3">How much, and how fast does it repay?</H1>
      <p className="mt-4 max-w-2xl text-lg text-ink-2">
        A what-if tool. You type plain numbers here because it runs only in your browser — nothing is sent anywhere. On the real desk, the same
        checks run on encrypted numbers.
      </p>
      <Badge tone="gold">Simulation — not on-chain</Badge>

      <div className="mt-8 grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Card>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Average daily sales" prefix="$" type="number" min="0" value={daily} onChange={(e) => setDaily(e.target.value)} />
            <Field label="Advance you want" prefix="$" type="number" min="0" value={ask} onChange={(e) => setAsk(e.target.value)} />
            <Field label="Lender ratio (× 30-day revenue)" type="number" step="0.05" value={ratio} onChange={(e) => setRatio(e.target.value)} />
            <Field label="Cap" prefix="$" type="number" value={cap} onChange={(e) => setCap(e.target.value)} />
            <Field label="Share of each sale" type="number" value={share} onChange={(e) => setShare(e.target.value)} hint="%" />
            <Field label="Flat fee" type="number" value={fee} onChange={(e) => setFee(e.target.value)} hint="%" />
          </div>
        </Card>
        <Card>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <p className="text-xs text-muted">Your limit</p>
              <p className="font-display text-3xl">{money(p.limit)}</p>
            </div>
            <div>
              <p className="text-xs text-muted">Decision</p>
              <p className={`font-display text-3xl ${p.approved ? 'text-ok' : 'text-no'}`}>{p.approved ? 'Approved' : 'Not approved'}</p>
            </div>
            <div>
              <p className="text-xs text-muted">Repaid in about</p>
              <p className="font-display text-3xl">{p.approved && Number.isFinite(p.days) ? `${p.days} days` : '—'}</p>
            </div>
          </div>
          {p.approved && (
            <>
              <svg viewBox={`0 0 ${W} ${H + 4}`} className="mt-6 w-full" role="img" aria-label="Amount owed falling over time">
                <line x1="0" y1={H} x2={W} y2={H} stroke="var(--line)" />
                <path d={`${path} L${W},${H} L0,${H} Z`} fill="var(--gold)" opacity="0.15" />
                <path d={path} fill="none" stroke="var(--gold-ink)" strokeWidth="2.5" />
              </svg>
              <p className="mt-3 text-sm text-ink-2">
                You owe <b>{money(p.owed)}</b>. About <b>{money(p.perDay)}</b> of each day’s sales repays it; you keep <b>{money(p.keep)}</b> a day. When
                sales slow down, repayments slow down too — there is no fixed instalment to miss.
              </p>
            </>
          )}
          {!p.approved && (
            <p className="mt-6 text-sm text-ink-2">
              On-chain, this request would receive an encrypted zero and the public would see only “not approved”. Lower the amount or grow sales.
            </p>
          )}
          <p className="mt-6 text-sm">
            Ready? <TextLink href="/merchant">Request it for real</TextLink>
          </p>
        </Card>
      </div>
    </div>
  );
}

'use client';

import { useEffect, useMemo, useState } from 'react';

import { Badge, Card, Eyebrow, Field, H1, TextLink } from '@/components/ui';
import { useAccount } from 'wagmi';
import { estimate,cashForecast } from '@/lib/finance';
import { useOffers } from '@/lib/hooks';
import { ACCRUE, money } from '@/lib/config';

/** Client-side simulation only. Nothing here touches the chain. */
export default function Planner({ embedded = false }: { embedded?: boolean }) {
  const offers = useOffers();
  const [term, setTerm] = useState('90');
  const [daily, setDaily] = useState('16.67');
  const [selected,setSelected] = useState('');
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('offer');
    if (id && /^[1-9]\d{0,17}$/.test(id)) setSelected(id);
  }, []);
  useEffect(() => {
    const o = offers.data?.find(x => String(x.id) === selected);
    if (!o) return;
    setRatio(String(o.advanceBps / 10000));
    setShare(String(o.repayBps / 100));
    setFee(String(o.feeBps / 100));
    setCap(String(Number(o.maxAdvance) / 1e6));
    setTerm(String(o.termDays));
  },[offers.data,selected]);
  const [ask, setAsk] = useState('400');
  const [ratio, setRatio] = useState('1');
  const [share, setShare] = useState('20');
  const [fee, setFee] = useState('8');
  const [cap, setCap] = useState('1000');

  const {address}=useAccount();
  const [future,setFuture]=useState('');
  const [closed,setClosed]=useState('0');
  const [decline,setDecline]=useState('0');
  useEffect(()=>{
    setAsk('400');
    if(embedded || !address || !selected)return;
    try{
      const draft=sessionStorage.getItem('plan:'+ACCRUE+':'+address+':'+selected);
      if(draft) setAsk(draft);
      sessionStorage.removeItem('plan:'+ACCRUE+':'+address+':'+selected);
    }catch{}
  },[address,selected,embedded]);
  const p = useMemo(() => {
    return estimate(+daily, +ask, +ratio, +share, +fee, +cap, +term);
  }, [daily, ask, ratio, share, fee, cap, term]);

  const stress=cashForecast(p.owed,Number(future||daily),+share,+term,+closed,+decline);
  const W = 560, H = 160;
  const path = p.curve.length > 1
    ? p.curve.map((v, i) => `${i === 0 ? 'M' : 'L'}${((i / (p.curve.length - 1)) * W).toFixed(1)},${(H - (v / (p.owed || 1)) * H).toFixed(1)}`).join(' ')
    : '';

  return (
    <div className={embedded ? "py-6" : "mx-auto max-w-6xl px-4 py-12 sm:px-6"}>
      {!embedded && <>
        <Eyebrow>Advance planner</Eyebrow>
        <H1 className="mt-3">How much, and how fast does it repay?</H1>
      </>}
      <p className="mt-4 max-w-2xl text-lg text-ink-2">
        Private estimates in your browser. Eligibility also depends on the revenue floor, funded wallets, available liquidity and loan status. The base case assumes constant sales. Stress-test your future cash flow below. Per-sale rounding may extend the estimate.
      </p>
      <Badge tone="gold">Simulation — not on-chain</Badge>

      <div className="mt-8 grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Card>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">Load offer terms<select className="rounded-lg border border-line bg-card p-2" value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Custom scenario</option>{offers.data?.map(o=><option key={String(o.id)} value={String(o.id)}>#{String(o.id)} {o.label}</option>)}</select></label>
            <Field label="Term in days" type="number" min="1" value={term} onChange={e=>setTerm(e.target.value)} />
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
              <p className="text-xs text-muted">Offer limit</p>
              <p className="font-display text-3xl">{money(p.limit)}</p>
            </div>
            <div>
              <p className="text-xs text-muted">Repayment by due date</p>
              <p className={`font-display text-3xl ${p.approved && !p.shortfall ? 'text-ok' : 'text-no'}`}>{!p.approved ? 'Check inputs' : p.shortfall ? 'Shortfall' : 'On track'}</p>
            </div>
            <div>
              <p className="text-xs text-muted">Repaid in about</p>
              <p className="font-display text-3xl">{p.approved && Number.isFinite(p.days) ? `${p.days} days` : '—'}</p>
            </div>
          </div>
          {p.approved && (
            <>
              <div className="mt-5 rounded-xl border border-line bg-paper-2 p-4">
                <p className="font-medium">{p.shortfall > 0 ? money(p.shortfall) + ' remaining at maturity' : 'Fits the simulated term'}</p>
                <p className="mt-2 text-sm">Required sales {money(p.requiredDaily)}/day · Estimated advance supported by cash flow {money(p.suggested)}</p>
                <p className="mt-2 text-sm">Estimated payoff {p.days > 36500 ? 'over 100 years' : new Date(Date.now()+p.days*86400000).toISOString().slice(0,10)} · {term} day term</p>
                <div className="mt-3 grid grid-cols-3 gap-2 text-sm">{[0.75,1,1.25].map((factor,i)=><div key={factor}><div className="text-muted">{['−25% sales','Base pace','+25% sales'][i]}</div>{Math.ceil(p.owed/(p.perDay*factor)-1e-9)} days</div>)}</div>
              </div>
              <svg viewBox={`0 0 ${W} ${H + 4}`} className="mt-6 w-full" role="img" aria-label="Amount owed falling over time">
                <line x1="0" y1={H} x2={W} y2={H} stroke="var(--line)" />
                <path d={`${path} L${W},${H} L0,${H} Z`} fill="var(--gold)" opacity="0.15" />
                <path d={path} fill="none" stroke="var(--gold-ink)" strokeWidth="2.5" />
              </svg>
              <p className="mt-3 text-sm text-ink-2">
                You owe <b>{money(p.owed)}</b>. About <b>{money(p.perDay)}</b> of each day’s sales repays it; you keep <b>{money(p.keep)}</b> a day. When
                sales slow down, repayments slow down too — debt can remain when the term ends.
              </p>
            </>
          )}
          {!p.approved && (
            <p className="mt-6 text-sm text-ink-2">
              Enter valid terms and a positive amount within the projected limit.
            </p>
          )}
          {!embedded && <p className="mt-6 text-sm">
            <a className="underline" href={selected?'/merchant?offer='+selected+'#financing':'/merchant#financing'} onClick={()=>{
              if(selected && address && p.approved)try{sessionStorage.setItem('plan:'+ACCRUE+':'+address+':'+selected,ask)}catch{}
            }}>Review terms in Financing</a>
          </p>}
        </Card>
      </div>
      <Card className="mt-5">
        <Eyebrow>Stress test · future sales</Eyebrow>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <Field label="Sales per trading day" type="number" min="0" placeholder={daily} value={future} onChange={e=>setFuture(e.target.value)}/>
          <Field label="Days closed during term" type="number" min="0" value={closed} onChange={e=>setClosed(e.target.value)}/>
          <Field label="Sales decline (%)" type="number" min="0" max="100" value={decline} onChange={e=>setDecline(e.target.value)}/>
        </div>
        <p className="mt-4" aria-live="polite">{stress?
          money(stress.paid)+' repaid · '+money(stress.retained)+' retained · '+money(stress.remaining)+' outstanding at maturity. '+(stress.dailyNeeded===null?'No trading days remain.':'Required per open day after any decline '+money(stress.dailyNeeded)+'.'):
          'Check the advance, percentage and days closed. Forecasts support terms up to 3,650 days.'}</p>
        <p className="mt-3 text-sm text-muted">Changing future sales leaves your historical limit unchanged. <TextLink href="/sandbox">Test refunds and verified sales</TextLink></p>
      </Card>
    </div>
  );
}

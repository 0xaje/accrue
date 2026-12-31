'use client';

import {useState} from 'react';
import Link from 'next/link';
import {Badge,Card,Eyebrow,Field,H1,cx} from '@/components/ui';
import {examples,evaluate,type Sample} from '@/lib/pilot';
import {money} from '@/lib/config';

const fields = [
  ['first','Buyer A · verified'],['second','Buyer B · verified'],['open','Unverified payments'],
  ['refund','Refund to buyer A'],['days','Active days (1 or 2)'],['ask','Requested advance'],
  ['daily','Future sales per day'],['share','Repayment share (%)'],['fee','Flat fee (%)'],['term','Term in days'],
] as const;

export default function Sandbox(){
  const [sample,setSample]=useState<Sample>(examples[0]);
  const [view,setView]=useState('Merchant');
  const p=evaluate(sample);
  const privateView=view==='Merchant';
  return <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
    <div className="flex items-center justify-between gap-3"><Eyebrow>Financing sandbox</Eyebrow><Badge tone="gold">Local simulation</Badge></div>
    <H1 className="mt-4">Which sales count?</H1>
    <p className="mt-3 max-w-2xl text-ink-2">Model repayment capacity from verified net sales with two buyers and a 30-day sales history. These are synthetic examples. Switching views illustrates privacy. Nothing is signed or sent to a contract.</p>
    <div className="my-6 flex flex-wrap gap-2">{examples.map(e=><button key={e.label} aria-pressed={e.label===sample.label} className={cx('rounded-full border border-line px-4 py-2 text-sm',sample.label===e.label?'bg-gold text-black':'bg-card')} onClick={()=>setSample(e)}>{e.label}</button>)}</div>
    <div className="mb-4 flex gap-2">{['Merchant','Lender','Public'].map(v=><button key={v} aria-pressed={v===view} className={cx('rounded-xl px-4 py-2',v===view?'bg-sealed text-white':'bg-paper-2')} onClick={()=>setView(v)}>{v}</button>)}</div>
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="space-y-4">
        <Card tone="sealed">
          <p className="text-sm text-gold">Model decision · 1× revenue · $1,000 cap</p>
          <div aria-live="polite" className="mt-3 font-display text-4xl">{!p?'Check inputs':p.approved?'Approved':'Declined'}</div>
          {p && privateView && <>
            <div className="mt-6 flex items-center justify-between gap-2"><span>All receipts</span><b>{money(p.gross)}</b></div>
            <div className="my-3 flex h-3 overflow-hidden rounded-full bg-white/20" aria-hidden>
              <div className="bg-gold" style={{width:p.gross?100*p.net/p.gross+'%':'0%'}}/>
            </div>
            <div className="flex justify-between gap-2"><span>Verified after refunds</span><b className="text-gold">{money(p.net)}</b></div>
            <p className="mt-3 text-sm text-stone-300">Principal limit {money(p.limit)} at the historical sales pace. Excluded {money(p.gross-p.net)} in unverified sales and returns.</p>
          </>}
          {!privateView && <p className="mt-4">Sales, refunds, rule results and changing debt stay sealed.</p>}
          {p?.approved && view!=='Public' && <p className="mt-4">Funded {money(sample.ask)} · Due {money(p.due)}</p>}
        </Card>
        {p && privateView && <Card><Eyebrow>Private checks</Eyebrow>
          <ul className="mt-3 divide-y divide-line">{p.checks.map(([label,ok])=><li key={label} className="flex justify-between gap-2 py-2 text-sm">{label}<b className={ok?'text-ok':'text-no'}>{ok?'Pass':'Fail'}</b></li>)}</ul>
          {p.approved && <div className="mt-4 rounded-xl bg-paper-2 p-4">
            <b>{p.remaining>0?money(p.remaining)+' still due at maturity':'Paid by day '+p.days}</b>
            <p className="mt-2 text-sm">{money(p.paid)} routed to escrow. The merchant keeps {money(p.keep)} over {sample.term} days.</p>
          </div>}
        </Card>}
      </div>
      {privateView?<Card>
        <div className="flex justify-between gap-2"><Eyebrow>Adjust assumptions</Eyebrow><button className="underline" onClick={()=>setSample(examples[0])}>Reset</button></div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">{fields.map(([k,label])=><Field key={k} type="number" min="0" step="any" label={label} value={Number.isFinite(sample[k])?sample[k]:''} onChange={e=>setSample({...sample,label:'Custom',[k]:e.target.valueAsNumber})}/>)}</div>
        {!p && <p role="alert" className="mt-3 text-no">Enter amounts from $0 to $1 million with up to two decimals. Refunds cannot exceed A’s sale. Use a positive request, 1–2 active days, 1–50% share, 0–50% fee and 1–365 days. Use whole percentages and days.</p>}
        <p className="mt-5 text-sm text-muted">Assumes sufficient liquidity, no existing debt or holds, independent buyers and one routed sale per future day. Estimates exclude gas and token rounding.</p>
      </Card>:<Card><Eyebrow>{view} view</Eyebrow><p className="mt-4">{view==='Lender'?'The lender can check funded principal and public progress milestones.':'An observer can see the outcome, addresses, timing and offer terms.'} The public decision cannot explain why an application failed.</p></Card>}
    </div>
    <div className="mt-6 flex flex-wrap gap-6 underline"><Link href="/judge">Replay a recorded v2 loan</Link><Link href="/verified">Processor pilot</Link><Link href="/planner">Plan repayment</Link><Link href="/demo">Open the v2 testnet demo</Link></div>
  </div>;
}

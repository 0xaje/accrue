'use client';

import Sandbox from '@/components/sandbox';
import Link from 'next/link';
import { useState } from 'react';
import { useReadContract } from 'wagmi';
import { ArrowUpRight, ArrowRight, LockKeyhole } from 'lucide-react';
import { accrueAbi, evidence as run } from '@/lib/generated';
import { chain, txUrl, LOAN_STATUS } from '@/lib/config';
import { Card, Eyebrow, H1, cx } from '@/components/ui';

const roles = ['Merchant', 'Customer A', 'Lender', 'Auditor', 'Public'] as const;
const steps = [
  { title: 'Two customers pay Ada', tx: 'customer B: pay encrypted $200',
    caption: 'Two encrypted payments establish a sales history. The wallet addresses and timing are public.',
    views: ['$300 + $200', '$300 paid', null, null, null] },
  { title: 'Did sales reach $400?', tx: 'proof #1 answer verified',
    caption: 'Ada lets her auditor see a sales snapshot. Everyone else can check the signed yes or no without seeing the receipts.',
    views: ['$500 sales', 'Yes · ≥ $400', 'Yes · ≥ $400', '$500 total', 'Yes · ≥ $400'] },
  { title: 'The first request fails', tx: 'public decision bit for loan #1',
    caption: 'Ada asked for more than the offer allowed. No funds moved. This replay skips the ten-minute cooldown.',
    views: ['$900 → $0', 'Rejected', 'Rejected', 'Rejected', 'Rejected'] },
  { title: 'Working capital arrives', tx: 'public decision bit for loan #2',
    caption: 'Open v2 approved $400. With an 8% fee, Ada owes $432. The separate verified pilot also checks whether projected repayments cover the fee and principal.',
    views: ['$400 received', 'Approved', '$400 funded', 'Approved', 'Approved'] },
  { title: 'A sale pays down debt', tx: 'customer A: pay encrypted $1,000',
    caption: 'A $200 drop in debt at a 20% repayment rate would reveal a $1,000 sale. Only Ada can read her running debt. The lender sees a milestone.',
    views: ['$800 kept · $200 repaid', '$1,000 paid', '≥25% repaid', '$500 snapshot', null] },
  { title: 'Ada closes the loan', tx: 'lender claims repayment escrow',
    caption: 'A $1,160 sale paid the last $232 automatically. The contract verified zero debt and the lender collected escrow once. This run used test tokens.',
    views: ['$0 remaining', 'Repaid', '$432 collected', 'Repaid', 'Repaid'] },
];

export default function JudgePage() {
  const [index, setIndex] = useState(0);
  const [role, setRole] = useState(0);
  const simulation = index === steps.length;
  const step = steps[index] ?? steps[0];
  const tx = run.steps.find(s => s.step.startsWith(step.tx))?.tx;
  const live = useReadContract({chainId: chain.id, address:run.accrue as `0x${string}`, abi:accrueAbi, functionName:'loanInfo', args:[2n], query:{retry:1}});
  return <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
    <Eyebrow>Interactive demo · No wallet needed</Eyebrow>
    <H1 className="mt-3">How Ada financed her bakery</H1>
    <p className="mt-3 max-w-2xl text-ink-2">Ada needs $400 for flour. Steps 1–6 replay a BSC testnet loan using disclosed figures. Switch roles to compare access. Step 7 simulates the separate verified pilot locally.</p>
    <div className={cx("mt-7 grid gap-5", !simulation && "md:grid-cols-[1fr_2fr]")}>
      <select aria-label="Demo step" value={index} onChange={e => setIndex(Number(e.target.value))}
        className={cx('focus-ring min-w-0 rounded-xl border border-line bg-card p-3', !simulation && 'md:hidden')}>
        {steps.map((s,i) => <option key={s.title} value={i}>{i+1}. {s.title}</option>)}
        <option value={steps.length}>7. Try a different amount</option>
      </select>
      {!simulation && <nav aria-label="Loan timeline" className="hidden content-start gap-1 md:grid">
        {steps.map((s,i)=><button key={s.title} aria-current={index===i?'step':undefined} className={cx('rounded-xl p-3 text-left text-sm',i===index?'bg-sealed text-white':'hover:bg-paper-2')} onClick={()=>setIndex(i)}>
          <span className="mr-3 font-mono text-gold-ink">0{i+1}</span>{s.title}</button>)}
        <button className="rounded-xl p-3 text-left text-sm hover:bg-paper-2"
          onClick={()=>setIndex(steps.length)}>
          <span className="mr-3 font-mono text-gold-ink">07</span>Try a different amount
        </button>
      </nav>}
      {simulation ? <div className="min-w-0"><Sandbox guided /></div> : <Card>
        <div className="flex flex-wrap gap-1.5">{roles.map((r,i)=><button key={r} aria-pressed={role===i} onClick={()=>setRole(i)} className={cx('rounded-full border border-line px-3 py-2 text-sm',role===i?'bg-gold text-black':'bg-paper')}>{r}</button>)}</div>
        <div className="mt-6 rounded-2xl bg-sealed p-6 text-white" aria-live="polite">
          <p className="text-xs uppercase tracking-widest text-gold">{roles[role]} · {index+1} / {steps.length}</p>
          <p className="mt-3 flex items-center gap-2 font-display text-3xl sm:text-4xl">{step.views[role] ?? <><LockKeyhole/> Amount sealed</>}</p>
          <p className="mt-4 text-sm leading-relaxed text-stone-300">{step.caption}</p>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          {tx && <a href={txUrl(tx)} target="_blank" rel="noreferrer" className="inline-flex items-center text-sm underline">Verify transaction <ArrowUpRight size={16}/></a>}
          <button className="inline-flex items-center gap-2 rounded-full bg-gold px-5 py-3 font-medium text-black" onClick={()=>setIndex(index+1)}>{index===steps.length-1?'Try a different amount':'Next step'} <ArrowRight size={16}/></button>
        </div>
      </Card>}
    </div>
    <div className="mt-6 flex flex-wrap justify-between gap-4 border-t border-line pt-5 text-sm">
      {!simulation && <p>Recorded loan #2 · BSC testnet · {live.data ? LOAN_STATUS[live.data[2]] + (live.data[4] ? ' · claimed' : '') : live.isError ? 'RPC unavailable' : 'Checking chain…'}</p>}
      {simulation && <button className="underline" onClick={()=>{setIndex(0);setRole(0)}}>Start again</button>}
      <div className="flex flex-wrap gap-4 underline">
        <Link href="/demo">Try on testnet</Link>
        <Link href="/evidence">Verify transactions</Link>
        <a href="https://github.com/0xaje/accrue">View GitHub</a>
      </div>
    </div>
  </div>;
}

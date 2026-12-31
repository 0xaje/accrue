'use client';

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
  { title: 'Prove a threshold', tx: 'proof #1 answer verified',
    caption: 'After an auditor grant, Ada also publishes a separate, signed yes to “at least $400?” A second proof for $5,000 returns no.',
    views: ['$500 sales', 'Yes · ≥ $400', 'Yes · ≥ $400', '$500 total', 'Yes · ≥ $400'] },
  { title: 'The first request fails', tx: 'public decision bit for loan #1',
    caption: 'Ada asked for more than the offer allowed. An encrypted zero moved. This replay skips the ten-minute cooldown.',
    views: ['$900 → $0', 'Rejected', 'Rejected', 'Rejected', 'Rejected'] },
  { title: 'Working capital arrives', tx: 'public decision bit for loan #2',
    caption: 'The successful advance carries an 8% flat fee. The public decision is signed by the Zama KMS.',
    views: ['$400 received', 'Approved', '$400 funded', 'Approved', 'Approved'] },
  { title: 'A sale pays down debt', tx: 'customer A: pay encrypted $1,000',
    caption: '20% goes to escrow. The lender verifies a milestone but cannot decrypt the changing debt. The auditor retains the earlier snapshot.',
    views: ['$800 kept · $200 repaid', '$1,000 paid', '≥25% repaid', '$500 snapshot', null] },
  { title: 'Ada closes the loan', tx: 'lender claims repayment escrow',
    caption: 'A $1,160 sale paid the last $232 automatically. The contract verified zero debt and the lender collected escrow once. This run used test tokens.',
    views: ['$0 remaining', 'Repaid', '$432 collected', 'Repaid', 'Repaid'] },
];

export default function JudgePage() {
  const [index, setIndex] = useState(0);
  const [role, setRole] = useState(0);
  const step = steps[index];
  const tx = run.steps.find(s => s.step.startsWith(step.tx))?.tx;
  const live = useReadContract({chainId: chain.id, address:run.accrue as `0x${string}`, abi:accrueAbi, functionName:'loanInfo', args:[2n], query:{retry:1}});
  return <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
    <Eyebrow>60-second replay · BSC testnet · v2</Eyebrow>
    <H1 className="mt-3">How Ada financed her bakery</H1>
    <p className="mt-3 max-w-2xl text-ink-2">Follow a recorded loan from checkout to collection. These role views illustrate permissions using disclosed demo figures. Switching tabs does not decrypt anything.</p>
    <div className="mt-7 grid gap-5 md:grid-cols-[1fr_2fr]">
      <nav aria-label="Loan timeline" className="grid content-start gap-1">
        {steps.map((s,i)=><button key={s.title} aria-current={index===i?'step':undefined} className={cx('rounded-xl p-3 text-left text-sm',i===index?'bg-sealed text-white':'hover:bg-paper-2')} onClick={()=>setIndex(i)}>
          <span className="mr-3 font-mono text-gold-ink">0{i+1}</span>{s.title}</button>)}
      </nav>
      <Card>
        <div className="flex flex-wrap gap-1.5">{roles.map((r,i)=><button key={r} aria-pressed={role===i} onClick={()=>setRole(i)} className={cx('rounded-full border border-line px-3 py-2 text-sm',role===i?'bg-gold text-black':'bg-paper')}>{r}</button>)}</div>
        <div className="mt-6 rounded-2xl bg-sealed p-6 text-white" aria-live="polite">
          <p className="text-xs uppercase tracking-widest text-gold">{roles[role]} · {index+1} / {steps.length}</p>
          <p className="mt-3 flex items-center gap-2 font-display text-4xl">{step.views[role] ?? <><LockKeyhole/> Amount sealed</>}</p>
          <p className="mt-4 text-sm leading-relaxed text-stone-300">{step.caption}</p>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          {tx && <a href={txUrl(tx)} target="_blank" rel="noreferrer" className="inline-flex items-center text-sm underline">Verify transaction <ArrowUpRight size={16}/></a>}
          <button className="inline-flex items-center gap-2 rounded-full bg-gold px-5 py-3 font-medium text-black" onClick={()=>setIndex((index+1)%steps.length)}>{index===steps.length-1?'Start again':'Next step'} <ArrowRight size={16}/></button>
        </div>
      </Card>
    </div>
    <div className="mt-6 flex flex-wrap justify-between gap-4 border-t border-line pt-5 text-sm">
      <p>Live read · v2 loan #2 · {live.data ? LOAN_STATUS[live.data[2]] + (live.data[4] ? ' · claimed' : '') : live.isError ? 'RPC unavailable' : 'Checking chain…'}</p>
      <div className="flex flex-wrap gap-4 underline"><Link href="/evidence">Evidence</Link><Link href="/verified">Two-day financing evidence</Link><Link href="/sandbox">Try scenarios</Link><Link href="/planner">Test repayment fit</Link><Link href="/demo">Wallet walkthrough</Link></div>
    </div>
  </div>;
}

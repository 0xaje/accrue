import { ArrowRight, Banknote, Eye, EyeOff, Landmark, Split, Store } from 'lucide-react';
import Link from 'next/link';

import { LensLedger } from '@/components/lens-ledger';
import { LiveStats } from '@/components/live-stats';
import { Eyebrow, H2 } from '@/components/ui';

const STEPS = [
  { icon: Store, title: 'Get paid', body: 'Share a payment link. In the verified revenue pilot, Zama lets the contract match encrypted payments to test orders from a simulated issuer. Refunds reduce eligible sales.' },
  { icon: Landmark, title: 'Check your limit', body: 'The pilot uses 30 days of verified sales to estimate how much you can repay on time, including the fee. That sets a cap on your advance.' },
  { icon: Split, title: 'Repay automatically', body: 'A share of each sale through Accrue repays the advance. If sales slow down or move elsewhere, you may still owe money on the due date.' },
];

const MATRIX: { what: string; m: boolean; l: boolean | 'bit'; a: boolean | 'consent'; p: boolean | 'bit' }[] = [
  { what: 'Each payment amount', m: true, l: false, a: false, p: false },
  { what: '30-day snapshot', m: true, l: false, a: 'consent', p: false },
  { what: 'Approved or not', m: true, l: 'bit', a: false, p: 'bit' },
  { what: 'Funded principal', m: true, l: true, a: false, p: false },
  { what: 'Remaining debt (v2)', m: true, l: false, a: false, p: false },
  { what: 'Repayment per sale', m: true, l: false, a: false, p: false },
  { what: 'Repaid ≥ 25 / 50 / 75 %', m: true, l: 'bit', a: false, p: 'bit' },
];

function Cell({ v }: { v: boolean | 'bit' | 'consent' }) {
  if (v === true) return <span className="inline-flex items-center gap-1 text-ok"><Eye className="size-4" /> sees</span>;
  if (v === 'bit') return <span className="inline-flex items-center gap-1 text-gold-ink">1 bit</span>;
  if (v === 'consent') return <span className="inline-flex items-center gap-1 text-info">if granted</span>;
  return <span className="inline-flex items-center gap-1 text-muted"><EyeOff className="size-4" /> sealed</span>;
}

export default function Home() {
  return (
    <div>
      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-12 sm:px-6 md:grid-cols-[1.1fr_1fr] md:pt-20">
        <div>
          <Eyebrow>Confidential credit · BNB Chain × Zama FHE</Eyebrow>
          <h1 className="mt-4 font-display text-5xl leading-[0.98] tracking-tight sm:text-6xl lg:text-7xl">
            Borrow against your sales.
            <br />
            <em className="text-gold-ink">Keep your business private.</em>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-2">
            Zama lets Accrue check whether you qualify for an advance while your sales stay encrypted. Repay from future sales through Accrue.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/#launch" className="focus-ring inline-flex items-center gap-2 rounded-full bg-gold px-5 py-3 font-medium text-[#17150f] shadow-[inset_0_-2px_0_rgba(0,0,0,0.15)] hover:brightness-105">
              Launch App <ArrowRight className="size-4" />
            </Link>
            <Link href="/judge" className="focus-ring inline-flex items-center gap-2 rounded-full border border-line bg-card px-5 py-3 font-medium hover:border-ink/40">
              Try interactive demo
            </Link>
          </div>
          <p className="mt-6 text-sm text-muted">Live on BSC testnet. Test dollars only — nothing here costs real money.</p>
        </div>
        <LensLedger />
      </section>

      <section id="how" className="scroll-mt-16 border-y border-line bg-paper-2/60">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <Eyebrow>How it works</Eyebrow>
          <ol className="mt-7 grid gap-8 md:grid-cols-3">
            {STEPS.map(({icon: Icon, title, body}, i) => (
              <li key={title}>
                <Icon className="size-6 text-gold-ink" aria-hidden />
                <h2 className="mt-4 font-display text-3xl">{i+1}. {title}</h2>
                <p className="mt-2 leading-relaxed text-ink-2">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <Eyebrow>Privacy</Eyebrow>
        <H2 className="mt-3">What can a lender see?</H2>
        <p className="mt-4 max-w-2xl text-lg text-ink-2">
          A lender can see whether you qualify and how much you borrow. Zama’s encryption keeps individual payment amounts
          and your sales total private. Wallet addresses, transaction times and repayment milestones remain public.
        </p>
        <details className="mt-5">
          <summary className="cursor-pointer font-medium underline decoration-gold underline-offset-4">Compare access by role</summary>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-line bg-card">
              <table className="w-full min-w-[520px] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="px-4 py-3 font-medium">Value</th>
                    <th className="px-4 py-3 font-medium">Merchant</th>
                    <th className="px-4 py-3 font-medium">Lender</th>
                    <th className="px-4 py-3 font-medium">Auditor</th>
                    <th className="px-4 py-3 font-medium">Public</th>
                  </tr>
                </thead>
                <tbody>
                  {MATRIX.map((r) => (
                    <tr key={r.what} className="border-b border-line/60 last:border-0">
                      <td className="px-4 py-3 font-medium">{r.what}</td>
                      <td className="px-4 py-3"><Cell v={r.m} /></td>
                      <td className="px-4 py-3"><Cell v={r.l} /></td>
                      <td className="px-4 py-3"><Cell v={r.a} /></td>
                      <td className="px-4 py-3"><Cell v={r.p} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
          </div>
          <Link href="/public" className="mt-4 inline-block underline">Inspect the public ledger</Link>
        </details>
        <details className="mt-4">
          <summary className="cursor-pointer font-medium underline decoration-gold underline-offset-4">Check live testnet activity</summary>
          <div className="mt-5"><LiveStats /></div>
        </details>
      </section>
      <section id="launch" className="mx-auto max-w-6xl scroll-mt-16 border-t border-line px-4 py-12 sm:px-6">
        <Eyebrow>Launch App · BSC testnet</Eyebrow>
        <H2 className="mt-3">Choose your role</H2>
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          {[
            { icon: Store, t: 'I run a business', b: 'Register, share your pay link, borrow against sales.', href: '/merchant' },
            { icon: Banknote, t: 'I provide capital', b: 'Publish terms, fund them, watch loans repay themselves.', href: '/lender' },
          ].map((c) => (
            <Link key={c.href} href={c.href} className="focus-ring group rounded-2xl border border-line bg-card p-6 transition hover:-translate-y-0.5 hover:border-gold">
              <c.icon className="size-6 text-gold-ink" aria-hidden />
              <p className="mt-4 font-display text-2xl">{c.t}</p>
              <p className="mt-1 text-ink-2">{c.b}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium">
                Open <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

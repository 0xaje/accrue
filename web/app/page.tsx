import { ArrowRight, Banknote, Eye, EyeOff, FileLock2, Landmark, ShieldCheck, Split, Store } from 'lucide-react';
import Link from 'next/link';

import { LensLedger } from '@/components/lens-ledger';
import { LiveStats } from '@/components/live-stats';
import { Eyebrow, H2 } from '@/components/ui';

const STEPS = [
  {
    icon: Store,
    title: 'Get paid',
    body: 'Customers pay through an Accrue link in confidential dollars (ERC-7984). The amount is encrypted in their browser and stays encrypted on BNB Chain.',
    sealed: 'Every amount',
  },
  {
    icon: FileLock2,
    title: 'Build a private record',
    body: 'Accrue adds each payment to an encrypted 30-day revenue figure. It is made of real payments, so it cannot be faked with a spreadsheet.',
    sealed: '30-day & lifetime revenue',
  },
  {
    icon: Landmark,
    title: 'Borrow on terms you can read',
    body: 'Lenders publish offers: how much per dollar of revenue, what share of sales repays, the fee. You ask for an encrypted amount.',
    sealed: 'The amount you ask for',
  },
  {
    icon: ShieldCheck,
    title: 'FHE decides',
    body: 'On ciphertexts, Accrue checks revenue ≥ threshold and amount ≤ limit and ≤ the lender’s funds. The world learns one bit: approved or not.',
    sealed: 'Revenue, limit, liquidity',
  },
  {
    icon: Split,
    title: 'Repay without thinking',
    body: 'Each later sale is split under encryption: a share repays the advance until it is covered, the rest is yours. Settlement is proven with a signed bit.',
    sealed: 'Each repayment, amount owed',
  },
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
            Your sales are your credit.
            <br />
            <em className="text-gold-ink">Nobody else needs to see them.</em>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-2">
            Accrue lets a small business get paid in encrypted dollars, qualify for an advance without opening its books, and repay it
            from sales routed through Accrue. Public observers see activity, while payment amounts stay encrypted.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/judge" className="focus-ring inline-flex items-center gap-2 rounded-full bg-gold px-5 py-3 font-medium text-[#17150f] shadow-[inset_0_-2px_0_rgba(0,0,0,0.15)] hover:brightness-105">
              Replay the loan <ArrowRight className="size-4" />
            </Link>
            <Link href="/public" className="focus-ring inline-flex items-center gap-2 rounded-full border border-line bg-card px-5 py-3 font-medium hover:border-ink/40">
              See what the public sees
            </Link>
          </div>
          <p className="mt-6 text-sm text-muted">Live on BSC testnet. Test dollars only — nothing here costs real money.</p>
        </div>
        <LensLedger />
      </section>

      {/* Problem */}
      <section className="border-y border-line bg-paper-2/60">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <Eyebrow>The problem</Eyebrow>
          <H2 className="mt-3 max-w-3xl">
            Ada sells 40 loaves a day. She needs $400 for flour before the holiday rush. Every option asks her to give up her privacy.
          </H2>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {[
              { t: 'The bank', b: 'wants six months of statements and a guarantor — then says no to a business this small.' },
              { t: 'The fintech lender', b: 'wants a live login to her payment account and keeps reading every sale for the life of the loan.' },
              { t: 'A public blockchain', b: 'would show every sale to every competitor, supplier and stranger, forever.' },
            ].map((x) => (
              <div key={x.t} className="rounded-2xl border border-line bg-card p-6">
                <p className="font-display text-xl">{x.t}</p>
                <p className="mt-2 text-ink-2">{x.b}</p>
              </div>
            ))}
          </div>
          <p className="mt-8 max-w-3xl text-lg text-ink-2">
            Revenue-based financing — repaid as a share of future sales — fits Ada perfectly. It just never worked without exposing her books.{' '}
            <strong className="text-ink">Fully homomorphic encryption changes that:</strong> a lender’s rules can run on her sales while they stay
            encrypted.
          </p>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <Eyebrow>How Accrue works</Eyebrow>
        <H2 className="mt-3">Five steps. Every number stays sealed.</H2>
        <ol className="mt-10 grid gap-5 md:grid-cols-2">
          {STEPS.map((s, i) => (
            <li
              key={s.title}
              className={`flex gap-5 rounded-2xl border border-line bg-card p-6 sm:p-7 ${i === STEPS.length - 1 ? 'md:col-span-2' : ''}`}
            >
              <span className="font-display text-5xl leading-none text-gold-ink tabular-nums">0{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2.5 font-display text-[26px] leading-tight">
                  <s.icon className="size-6 shrink-0 text-gold-ink" aria-hidden />
                  {s.title}
                </p>
                <p className="mt-3 text-lg leading-relaxed text-ink">{s.body}</p>
                <p className="mt-4 inline-flex items-center gap-2 rounded-lg bg-sealed px-3 py-1.5 text-sm font-medium text-gold">
                  <FileLock2 className="size-4" /> Sealed: {s.sealed}
                </p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-8 overflow-x-auto rounded-2xl border border-black/40 bg-sealed p-5 font-mono text-[13px] leading-relaxed text-[#d9d2bf]">
          <p className="text-[#9c9583]">{'// evaluated on ciphertexts inside Accrue.sol — nobody sees the inputs'}</p>
          <p>
            <span className="text-gold">approved</span> = revenue30d ≥ minRevenue ∧ ask ≤ min(revenue30d × ratio, cap) ∧ ask ≤ liquidity ∧ ask &gt; 0 ∧ fundedWallets ≥ minimum
          </p>
          <p>
            <span className="text-gold">principal</span> = select(approved, ask, 0)
          </p>
          <p>
            <span className="text-gold">repay</span> = min(sale × share, owed) <span className="text-[#9c9583]">{'// on every later sale'}</span>
          </p>
        </div>
      </section>

      {/* Who sees what */}
      <section className="border-y border-line bg-paper-2/60">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="grid gap-10 md:grid-cols-[1fr_1.4fr]">
            <div>
              <Eyebrow>Who can decrypt what</Eyebrow>
              <H2 className="mt-3">Each person sees exactly what their job needs.</H2>
              <p className="mt-4 text-ink-2">
                Access is enforced by Zama’s on-chain access list and threshold key management, not by our server. Public answers are single
                bits, each accepted on-chain only with the Zama KMS signatures.
              </p>
              <Link href="/attack-lab" className="mt-6 inline-flex items-center gap-2 font-medium underline decoration-gold decoration-2 underline-offset-4">
                Try to break it in the Attack lab <ArrowRight className="size-4" />
              </Link>
            </div>
            <div className="overflow-x-auto rounded-2xl border border-line bg-card">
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
          </div>
        </div>
      </section>

      {/* Live */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Eyebrow>Live on BSC testnet</Eyebrow>
            <H2 className="mt-3">Read straight from the contract, right now.</H2>
          </div>
          <Link href="/evidence" className="inline-flex items-center gap-2 font-medium underline decoration-gold decoration-2 underline-offset-4">
            See the recorded end-to-end run <ArrowRight className="size-4" />
          </Link>
        </div>
        <div className="mt-8">
          <LiveStats />
        </div>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {[
            { icon: Store, t: 'I run a business', b: 'Register, share your pay link, borrow against sales.', href: '/merchant' },
            { icon: Banknote, t: 'I lend', b: 'Publish terms, fund them, watch loans repay themselves.', href: '/lender' },
            { icon: Eye, t: 'I just want to look', b: 'See what a stranger sees: addresses, timing, single bits.', href: '/public' },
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

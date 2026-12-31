'use client';

import { Lock } from 'lucide-react';
import { useState } from 'react';

import { cx } from './ui';

// Illustration only: shows how the SAME ledger looks through each role's lens. Real values live in the app.
// Fixed at the time of Ada's grant. A grant does not expose subsequent sales.
const ROWS = [
  { who: 'Customer A', amount: 300 },
  { who: 'Customer B', amount: 200 },
];
const total = ROWS.reduce((sum, row) => sum + row.amount, 0);
const LENSES = ['Merchant', 'Auditor', 'Lender', 'Public'] as const;
type Lens = (typeof LENSES)[number];

export function LensLedger() {
  const [lens, setLens] = useState<Lens>('Public');


  return (
    <div className="relative">
      <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-gold/20 blur-3xl" aria-hidden />
      <div className="overflow-hidden rounded-3xl border border-black/50 bg-sealed text-[#f5f0e2] shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-3">
          <span className="whitespace-nowrap font-mono text-[11px] uppercase tracking-[0.2em] text-[#9c9583]">Ada&apos;s Bakery · ledger</span>
          <div role="tablist" aria-label="View as" className="flex rounded-full bg-white/5 p-0.5">
            {LENSES.map((l) => (
              <button
                key={l}
                role="tab"
                aria-selected={lens === l}
                onClick={() => setLens(l)}
                className={cx('rounded-full px-3 py-1 text-xs transition', lens === l ? 'bg-gold text-[#17150f]' : 'text-[#d9d2bf] hover:text-white')}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        <ul className="divide-y divide-white/5 px-5">
          {ROWS.map((r) => (
              <li key={r.who} className="flex items-center justify-between gap-3 py-3 text-sm"
              >
                <span className="text-[#d9d2bf]">{r.who}</span>
                {lens === 'Merchant' ? (
                  <span className="font-display text-lg text-white tabular-nums">${r.amount.toFixed(2)}</span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs">
                    <Lock className="size-3 text-gold" />
                    <span className="cipher">Encrypted</span>
                  </span>
                )}
              </li>
            ))}
        </ul>
        <div className="grid grid-cols-2 gap-px border-t border-white/10 bg-white/5 text-sm">
          <div className="bg-sealed px-5 py-4">
            <p className="text-[11px] uppercase tracking-wider text-[#9c9583]">{lens === 'Auditor' ? 'Shared snapshot' : '30-day revenue'}</p>
            {lens === 'Merchant' || lens === 'Auditor' ? (
              <p className="font-display text-2xl text-white tabular-nums">${total.toFixed(2)}</p>
            ) : (
              <p className="mt-1 inline-flex items-center gap-1.5 font-mono text-xs">
                <Lock className="size-3 text-gold" /> <span className="cipher">sealed</span>
              </p>
            )}
          </div>
          <div className="bg-sealed px-5 py-4">
            <p className="text-[11px] uppercase tracking-wider text-[#9c9583]">{lens === 'Auditor' ? 'Access' : 'Advance check'}</p>
            {lens === 'Public' ? (
              <p className="mt-1 text-[#d9d2bf]"><span className="text-gold">Approved</span></p>
            ) : lens === 'Lender' ? (
              <p className="mt-1 text-[#d9d2bf]">Funded <span className="text-white">$400</span></p>
            ) : lens === 'Auditor' ? (
              <p className="mt-1 text-[#d9d2bf]">One snapshot with consent</p>
            ) : (
              <p className="mt-1 text-[#d9d2bf]">$400 received · <span className="text-white">20% per sale</span></p>
            )}
          </div>
        </div>
      </div>
      <p className="mt-3 text-center font-mono text-[10px] uppercase tracking-widest text-muted">Open v2 example · Switch roles to compare access.</p>
    </div>
  );
}

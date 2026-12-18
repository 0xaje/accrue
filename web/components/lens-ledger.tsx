'use client';

import { AnimatePresence, motion } from 'motion/react';
import { Lock } from 'lucide-react';
import { useEffect, useState } from 'react';

import { cx } from './ui';

// Illustration only: shows how the SAME ledger looks through each role's lens. Real values live in the app.
const ROWS = [
  { who: 'Customer 0x3f…a1', amount: 42.5, handle: '0x9c41e07b…02ff' },
  { who: 'Customer 0x88…0c', amount: 118, handle: '0x51ad9e3c…02ff' },
  { who: 'Customer 0xd2…7e', amount: 16.25, handle: '0xe6c6ffe9…02ff' },
  { who: 'Customer 0x0b…94', amount: 230, handle: '0x7a03bd14…02ff' },
  { who: 'Customer 0x5e…3b', amount: 64, handle: '0x2f9be851…02ff' },
];
const LENSES = ['Merchant', 'Auditor', 'Lender', 'Public'] as const;
type Lens = (typeof LENSES)[number];

export function LensLedger() {
  const [lens, setLens] = useState<Lens>('Public');
  const [count, setCount] = useState(2);
  useEffect(() => {
    const id = setInterval(() => setCount((c) => (c >= ROWS.length ? 2 : c + 1)), 2600);
    return () => clearInterval(id);
  }, []);
  const rows = ROWS.slice(0, count);
  const total = rows.reduce((s, r) => s + r.amount, 0);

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
          <AnimatePresence initial={false}>
            {rows.map((r) => (
              <motion.li
                key={r.handle}
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="flex items-center justify-between gap-3 py-3 text-sm"
              >
                <span className="text-[#d9d2bf]">{lens === 'Lender' ? 'A customer' : r.who}</span>
                {lens === 'Merchant' || lens === 'Auditor' ? (
                  <span className="font-display text-lg text-white tabular-nums">${r.amount.toFixed(2)}</span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs">
                    <Lock className="size-3 text-gold" />
                    <span className="cipher">{r.handle}</span>
                  </span>
                )}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        <div className="grid grid-cols-2 gap-px border-t border-white/10 bg-white/5 text-sm">
          <div className="bg-sealed px-5 py-4">
            <p className="text-[11px] uppercase tracking-wider text-[#9c9583]">30-day revenue</p>
            {lens === 'Merchant' || lens === 'Auditor' ? (
              <p className="font-display text-2xl text-white tabular-nums">${total.toFixed(2)}</p>
            ) : (
              <p className="mt-1 inline-flex items-center gap-1.5 font-mono text-xs">
                <Lock className="size-3 text-gold" /> <span className="cipher">sealed</span>
              </p>
            )}
          </div>
          <div className="bg-sealed px-5 py-4">
            <p className="text-[11px] uppercase tracking-wider text-[#9c9583]">Advance check</p>
            {lens === 'Public' ? (
              <p className="mt-1 text-[#d9d2bf]">Approved: <span className="text-gold">yes</span> · 1 bit</p>
            ) : lens === 'Lender' ? (
              <p className="mt-1 text-[#d9d2bf]">Qualifies ✓ · owed <span className="text-white">$432</span></p>
            ) : lens === 'Auditor' ? (
              <p className="mt-1 text-[#d9d2bf]">Read-only · granted by the merchant</p>
            ) : (
              <p className="mt-1 text-[#d9d2bf]">Limit 1× revenue · <span className="text-white">20% per sale</span></p>
            )}
          </div>
        </div>
      </div>
      <p className="mt-3 text-center font-mono text-[10px] uppercase tracking-widest text-muted">Illustration with sample numbers — switch the lens. The live version is on the Public view.</p>
    </div>
  );
}

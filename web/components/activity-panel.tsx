'use client';

import { CheckCircle2, History, X, XCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { short, txUrl } from '@/lib/config';
import { clearActivity, useActivity } from '@/lib/use-tx';

/** Everything this browser did through Accrue: each action, its transaction and whether it worked. */
export function ActivityPanel() {
  const items = useActivity();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const fresh = Math.max(0, items.length - seen);

  useEffect(() => {
    if (!open) return;
    setSeen(items.length);
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open, items.length]);

  useEffect(() => setSeen((s) => (s === 0 ? items.length : s)), [items.length]);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        aria-label="Your activity"
        aria-expanded={open}
        className="focus-ring relative rounded-full border border-line bg-card p-2 text-ink transition hover:border-gold"
      >
        <History className="size-4" />
        {fresh > 0 && <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-gold text-[10px] font-bold text-[#17150F]">{fresh}</span>}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-50 w-[min(92vw,420px)] rounded-2xl border border-line bg-card p-4 shadow-xl">
          <div className="flex items-center justify-between">
            <p className="font-display text-xl">Your activity</p>
            <button className="focus-ring rounded-md p-1 hover:bg-paper-2" onClick={() => setOpen(false)} aria-label="Close">
              <X className="size-4" />
            </button>
          </div>
          <p className="mt-1 text-sm text-muted">Kept in this browser only. Amounts are never recorded here.</p>
          <ul className="mt-3 max-h-[60vh] space-y-2 overflow-y-auto pr-1">
            {items.length === 0 && <li className="rounded-xl border border-dashed border-line p-4 text-sm text-ink-2">Nothing yet. Your actions will appear here as you go.</li>}
            {items.map((a) => (
              <li key={a.id} className="flex gap-3 rounded-xl border border-line px-3 py-2.5">
                {a.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok" /> : <XCircle className="mt-0.5 size-4 shrink-0 text-no" />}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{a.label}</p>
                  {a.note && <p className="text-xs text-no">{a.note}</p>}
                  <p className="mt-0.5 text-xs text-muted">
                    {new Date(a.at).toLocaleString()} {a.account && `· ${short(a.account)}`}{' '}
                    {a.hash && (
                      <a className="underline" href={txUrl(a.hash)} target="_blank" rel="noreferrer">
                        transaction
                      </a>
                    )}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          {items.length > 0 && (
            <button className="mt-3 text-xs text-muted underline" onClick={clearActivity}>
              Clear this list
            </button>
          )}
        </div>
      )}
    </div>
  );
}

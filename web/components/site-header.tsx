'use client';

import { Menu, Moon, Sun, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { ActivityPanel } from './activity-panel';
import { ConnectButton } from './connect-button';
import { Logo } from './logo';
import { cx } from './ui';

const NAV = [
  { href: '/judge', label: 'Replay' },
  { href: '/sandbox', label: 'Sandbox' },
  { href: '/demo', label: 'Demo' },
  { href: '/merchant', label: 'Merchant' },
  { href: '/lender', label: 'Lender' },
  { href: '/auditor', label: 'Auditor' },
  { href: '/public', label: 'Public view' },
  { href: '/attack-lab', label: 'Attack lab' },
  { href: '/planner', label: 'Planner' },
  { href: '/evidence', label: 'Evidence' },
];

export function ThemeToggle() {
  const [theme, setTheme] = useState<string>();
  useEffect(() => setTheme(document.documentElement.dataset.theme), []);
  const flip = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('accrue-theme', next);
    setTheme(next);
  };
  return (
    <button onClick={flip} aria-label="Switch light or dark theme" className="focus-ring rounded-full border border-line bg-card p-2 text-ink transition hover:border-gold">
      {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  );
}

export function SiteHeader() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-3 sm:gap-4 sm:px-6">
        <Link href="/" className="focus-ring rounded-lg" aria-label="Accrue home">
          <Logo />
        </Link>
        <span className="hidden rounded-full border border-gold/50 bg-gold-soft px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-gold-ink 2xl:inline">
          BSC testnet
        </span>
        <nav className="ml-4 hidden flex-1 items-center gap-1 2xl:flex" aria-label="Main">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={cx(
                'focus-ring whitespace-nowrap rounded-full px-3 py-1.5 text-sm transition',
                path?.startsWith(n.href) ? 'bg-ink text-paper' : 'text-ink-2 hover:bg-paper-2',
              )}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <ThemeToggle />
          <ActivityPanel />
          <ConnectButton />
          <button className="focus-ring rounded-full border border-line bg-card p-2 2xl:hidden" onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open}>
            {open ? <X className="size-4" /> : <Menu className="size-4" />}
          </button>
        </div>
      </div>
      {open && (
        <nav className="border-t border-line bg-paper px-4 py-3 2xl:hidden" aria-label="Mobile">
          <div className="grid grid-cols-2 gap-1">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className={cx('rounded-lg px-3 py-2 text-sm', path?.startsWith(n.href) ? 'bg-ink text-paper' : 'hover:bg-paper-2')}>
                {n.label}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}

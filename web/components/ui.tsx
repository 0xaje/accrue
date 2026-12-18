'use client';

import { Check, ExternalLink, Loader2, Lock, ShieldAlert, X } from 'lucide-react';
import Link from 'next/link';
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';

import { txUrl } from '@/lib/config';
import type { Phase } from '@/lib/use-tx';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

type Variant = 'gold' | 'ink' | 'ghost' | 'danger';
export function Button({
  variant = 'ink',
  loading,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  const styles: Record<Variant, string> = {
    gold: 'bg-gold text-[#17150f] hover:brightness-105 shadow-[inset_0_-2px_0_rgba(0,0,0,0.15)]',
    ink: 'bg-ink text-paper hover:opacity-90',
    ghost: 'border border-line bg-card text-ink hover:border-ink/40',
    danger: 'border border-no/40 bg-no-soft text-no hover:border-no',
  };
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={cx(
        'focus-ring inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50',
        styles[variant],
        className,
      )}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function Card({ children, className, tone = 'card' }: { children: ReactNode; className?: string; tone?: 'card' | 'sealed' | 'gold' }) {
  const tones = {
    card: 'bg-card border-line',
    sealed: 'bg-sealed border-black/40 text-[#f5f0e2]',
    gold: 'bg-gold-soft border-gold/40',
  };
  return <div className={cx('min-w-0 rounded-2xl border p-5 shadow-card sm:p-6', tones[tone], className)}>{children}</div>;
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx('font-mono text-[11px] uppercase tracking-[0.18em] text-muted', className)}>{children}</p>;
}

export function H1({ children, className }: { children: ReactNode; className?: string }) {
  return <h1 className={cx('font-display text-4xl leading-[1.05] tracking-tight sm:text-5xl', className)}>{children}</h1>;
}
export function H2({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cx('font-display text-2xl leading-tight tracking-tight sm:text-3xl', className)}>{children}</h2>;
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'ok' | 'no' | 'gold' | 'info' }) {
  const t = {
    neutral: 'bg-paper-2 text-ink-2 border-line',
    ok: 'bg-ok-soft text-ok border-ok/30',
    no: 'bg-no-soft text-no border-no/30',
    gold: 'bg-gold-soft text-gold-ink border-gold/40',
    info: 'bg-paper-2 text-info border-info/30',
  }[tone];
  return <span className={cx('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium', t)}>{children}</span>;
}

export function Field({
  label,
  hint,
  prefix,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode; prefix?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-ink-2">{label}</span>
      <span className="focus-within:border-gold flex items-center rounded-xl border border-line bg-paper px-3 transition">
        {prefix && <span className="mr-1 text-muted">{prefix}</span>}
        <input {...rest} className="w-full bg-transparent py-2.5 text-ink outline-none placeholder:text-muted/60" />
      </span>
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

const PHASES: Record<Exclude<Phase, 'idle'>, string> = {
  encrypting: 'Encrypting in your browser with Zama FHE…',
  signing: 'Confirm in your wallet…',
  mining: 'Waiting for BNB Chain to include it…',
  revealing: 'Asking the Zama KMS for a signed public answer…',
  done: 'Done',
  error: 'Something went wrong',
};

export function TxStatus({ phase, hash, error }: { phase: Phase; hash?: string; error?: string }) {
  if (phase === 'idle') return null;
  const busy = phase !== 'done' && phase !== 'error';
  return (
    <div
      role="status"
      aria-live="polite"
      className={cx(
        'mt-4 flex items-start gap-3 rounded-xl border px-3.5 py-3 text-sm',
        phase === 'error' ? 'border-no/30 bg-no-soft text-no' : phase === 'done' ? 'border-ok/30 bg-ok-soft text-ok' : 'border-line bg-paper-2 text-ink-2',
      )}
    >
      <span className="mt-0.5">
        {busy ? <Loader2 className="size-4 animate-spin" /> : phase === 'done' ? <Check className="size-4" /> : <ShieldAlert className="size-4" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block">{phase === 'error' ? error : PHASES[phase]}</span>
        {hash && (
          <a className="mt-1 inline-flex items-center gap-1 font-mono text-xs underline underline-offset-2" href={txUrl(hash)} target="_blank" rel="noreferrer">
            {hash.slice(0, 18)}… on BscScan <ExternalLink className="size-3" />
          </a>
        )}
      </span>
    </div>
  );
}

export function Pill({ ok, children }: { ok: boolean | undefined; children: ReactNode }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 text-sm', ok === undefined ? 'text-muted' : ok ? 'text-ok' : 'text-no')}>
      {ok === undefined ? <Lock className="size-3.5" /> : ok ? <Check className="size-3.5" /> : <X className="size-3.5" />}
      {children}
    </span>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="focus-ring font-medium text-ink underline decoration-gold decoration-2 underline-offset-4 hover:decoration-ink">
      {children}
    </Link>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">{children}</div>;
}

'use client';

import { useZamaSDK } from '@zama-fhe/react-sdk';
import { Eye, Lock, ShieldX, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Address, Hex } from 'viem';
import { useAccount } from 'wagmi';

import { decryptHandle, explainError, isSet } from '@/lib/accrue-client';
import { paymentLabel } from '@/lib/finance';
import { ACCRUE, money } from '@/lib/config';

import { cx } from './ui';

const GLYPHS = '0123456789abcdef';

/**
 * A value as the chain stores it: an FHE ciphertext handle. "Unseal" asks the Zama KMS to decrypt it for the
 * connected wallet (after an EIP-712 permit). If the wallet is not on the ACL, the refusal is shown as-is.
 */
export function Sealed(props: React.ComponentProps<typeof SealedValue>) {
  const { address, chainId } = useAccount();
  return <SealedValue key={[chainId, address, props.contract, props.handle].join(':')} {...props} />;
}

function SealedValue({
  handle,
  label,
  contract = ACCRUE,
  format = 'money',
  size = 'md',
  autoHint,
  who,
}: {
  handle?: Hex | null;
  label?: string;
  contract?: Address;
  format?: 'money' | 'bool' | 'raw' | 'payment';
  size?: 'sm' | 'md' | 'lg';
  autoHint?: string;
  /** Plain-language list of who can decrypt this value (mirrors the on-chain access list). */
  who?: string;
}) {
  const sdk = useZamaSDK();
  const { address, chainId, isConnected } = useAccount();
  const [state, setState] = useState<'sealed' | 'working' | 'open' | 'refused'>('sealed');
  const [value, setValue] = useState<string>('');
  const [display, setDisplay] = useState<string>('');
  const [error, setError] = useState<string>();
  const viewer = `${address ?? ''}:${chainId ?? ''}`;
  const owner = useRef<string>(viewer);

  // Never keep a value decrypted for another account, another network or another ciphertext.
  useEffect(() => {
    if (owner.current !== viewer) {
      owner.current = viewer;
      setState('sealed');
      setValue('');
    }
  }, [viewer]);
  useEffect(() => {
    setState('sealed');
    setValue('');
  }, [handle]);

  // Scramble-in animation when a value is unsealed.
  useEffect(() => {
    if (state !== 'open') return;
    const reduce = typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || format === 'payment') return setDisplay(value);
    let frame = 0;
    const total = 16;
    const id = setInterval(() => {
      frame++;
      const keep = Math.floor((value.length * frame) / total);
      setDisplay(
        value
          .split('')
          .map((ch, i) => (i < keep || !/[0-9]/.test(ch) ? ch : GLYPHS[Math.floor(Math.random() * 10)]))
          .join(''),
      );
      if (frame >= total) clearInterval(id);
    }, 28);
    return () => clearInterval(id);
  }, [state, value]);

  const has = isSet(handle);
  const sizes = { sm: 'text-base', md: 'text-2xl', lg: 'text-4xl sm:text-5xl' };

  async function unseal() {
    if (!has) return;
    setState('working');
    setError(undefined);
    try {
      const v = await decryptHandle(sdk, handle!, contract);
      const text = format === 'payment' ? paymentLabel(BigInt(v as bigint)) : format === 'bool' ? (v ? 'Yes' : 'No') : format === 'raw' ? String(v) : money(BigInt(v as bigint));
      setValue(text);
      setState('open');
    } catch (e) {
      setError(explainError(e));
      setState('refused');
    }
  }

  return (
    <div className="min-w-0">
      {label && <p className="mb-1 text-xs font-medium uppercase tracking-wider text-muted">{label}</p>}
      <div className="flex flex-wrap items-center gap-3">
        {state === 'open' ? (
          <span className={cx('font-display tabular-nums tracking-tight', sizes[size])}>{display}</span>
        ) : (
          <span
            title={has ? `Ciphertext handle ${handle}` : 'Nothing recorded yet'}
            className={cx(
              'inline-flex max-w-full items-center gap-2 rounded-lg bg-sealed px-2.5 py-1.5 font-mono',
              size === 'lg' ? 'text-sm sm:text-base' : 'text-xs',
            )}
          >
            <Lock className="size-3.5 shrink-0 text-sealed-ink" aria-hidden />
            <span className={cx('truncate', has ? 'cipher' : 'text-sealed-dim')}>
              {has ? `${handle!.slice(0, 14)}…${handle!.slice(-6)}` : 'no value yet'}
            </span>
          </span>
        )}
        {has && state !== 'open' && (
          <button
            onClick={unseal}
            disabled={!isConnected || state === 'working'}
            className="focus-ring inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1 text-xs font-medium text-ink transition hover:border-gold disabled:opacity-50"
          >
            <Eye className="size-3.5" aria-hidden />
            {state === 'working' ? 'Asking Zama KMS…' : isConnected ? 'Unseal' : 'Connect to unseal'}
          </button>
        )}
      </div>
      {state === 'refused' && (
        <p className="mt-2 flex items-start gap-1.5 text-xs text-no">
          <ShieldX className="mt-px size-3.5 shrink-0" aria-hidden /> {error}
        </p>
      )}
      {who && (
        <p className="mt-1.5 text-xs leading-snug text-muted">
          <Users className="mr-1 inline size-3.5 align-[-2px]" aria-hidden />
          Who can see this: <span className="font-medium text-ink-2">{who}</span>
        </p>
      )}
      {autoHint && state === 'sealed' && <p className="mt-1.5 text-xs text-muted">{autoHint}</p>}
    </div>
  );
}

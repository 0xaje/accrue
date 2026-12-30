'use client';

import { BadgeCheck, Check, Copy, ShieldQuestion, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { isAddress, zeroAddress, type Address } from 'viem';

import { actions } from '@/lib/actions';
import { money, toUnits } from '@/lib/config';
import { useProofs } from '@/lib/hooks';
import { useTx } from '@/lib/use-tx';

import { Button, Card, Eyebrow, Field, TxStatus } from './ui';

const PRESETS = [
  { purpose: 'Shop lease application', amount: '1000' },
  { purpose: 'Supplier credit line', amount: '2500' },
  { purpose: 'Small-business grant', amount: '500' },
];

/** Selective disclosure: prove a revenue threshold to a third party without revealing the figure. */
export function RevenueProofs({ merchant }: { merchant: Address }) {
  const tx = useTx();
  const proofs = useProofs(merchant);
  const [purpose, setPurpose] = useState(PRESETS[0].purpose);
  const [amount, setAmount] = useState(PRESETS[0].amount);
  const [audience, setAudience] = useState('');
  const [copied, setCopied] = useState<string>();
  const busy = tx.phase !== 'idle' && tx.phase !== 'done' && tx.phase !== 'error';

  function copy(id: bigint) {
    navigator.clipboard.writeText(`${location.origin}/proof/${id}`).then(() => {
      setCopied(id.toString());
      setTimeout(() => setCopied(undefined), 1500);
    });
  }

  return (
    <Card>
      <div className="flex items-center gap-2">
        <ShieldQuestion className="size-5 text-gold-ink" aria-hidden />
        <Eyebrow>Prove it without showing it</Eyebrow>
      </div>
      <p className="mt-2 text-ink-2">
        A landlord, supplier or grant officer wants to know you earn enough. Prove “my last 30 days were at least $X”. They get a verified yes
        or no. Your actual revenue stays sealed.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.purpose}
            type="button"
            onClick={() => (setPurpose(p.purpose), setAmount(p.amount))}
            className={`focus-ring rounded-full border px-3 py-1.5 text-sm ${purpose === p.purpose ? 'border-gold bg-gold-soft' : 'border-line hover:border-ink/30'}`}
          >
            {p.purpose}
          </button>
        ))}
      </div>
      <form
        className="mt-4 grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!purpose.trim() || !amount) return;
          actions.proveRevenue(tx, toUnits(amount), isAddress(audience) ? (audience as Address) : zeroAddress, purpose.trim().slice(0, 80));
        }}
      >
        <p className="text-sm text-muted">Anyone can see this purpose, audience, threshold and result permanently. Multiple proofs can narrow your revenue range.</p>
          <Field label="What is it for?" maxLength={80} value={purpose} onChange={(e) => setPurpose(e.target.value)} required />
        <Field label="Prove revenue is at least" prefix="$" type="number" min="1" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        <div className="sm:col-span-2">
          <Field
            label="Who is asking? (optional wallet address)"
            placeholder="0x… leave empty for anyone with the link"
            value={audience}
            onChange={(e) => setAudience(e.target.value)}
          />
        </div>
        <Button variant="gold" type="submit" loading={busy} className="sm:col-span-2">
          Create a verified proof
        </Button>
      </form>
      <p className="mt-2 text-xs text-muted">Two transactions: the check runs on your encrypted revenue, then Zama’s KMS signs the yes/no and the contract verifies it.</p>
      <TxStatus phase={tx.phase} hash={tx.hash} error={tx.error} />

      {(proofs.data?.length ?? 0) > 0 && (
        <ul className="mt-5 grid gap-2 border-t border-line pt-4">
          {proofs.data!.map((p) => (
            <li key={p.id.toString()} className="flex flex-wrap items-center gap-3 rounded-xl border border-line px-3 py-2.5">
              {!p.revealed ? (
                <ShieldQuestion className="size-5 text-muted" />
              ) : p.result ? (
                <BadgeCheck className="size-5 text-ok" />
              ) : (
                <XCircle className="size-5 text-no" />
              )}
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {p.purpose}: revenue ≥ {money(p.threshold, { cents: false })}
                </p>
                <p className="text-sm text-muted">
                  #{p.id.toString()} · {new Date(p.createdAt * 1000).toLocaleDateString()} ·{' '}
                  {!p.revealed ? 'answer not published yet' : p.result ? 'verified: yes' : 'verified: no'}
                </p>
              </div>
              {!p.revealed && (
                <Button variant="ghost" onClick={() => actions.revealProof(tx, p.id, p.answer)}>
                  Publish answer
                </Button>
              )}
              <Link className="text-sm underline underline-offset-4" href={`/proof/${p.id}`}>
                Open
              </Link>
              <button className="focus-ring rounded-md p-1.5 hover:bg-paper-2" aria-label="Copy proof link" onClick={() => copy(p.id)}>
                {copied === p.id.toString() ? <Check className="size-4 text-ok" /> : <Copy className="size-4" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

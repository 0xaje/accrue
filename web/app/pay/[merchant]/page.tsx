'use client';

import { Lock, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { use, useEffect, useState } from 'react';
import { isAddress, type Address } from 'viem';

import { ConnectButton } from '@/components/connect-button';
import { LogoMark } from '@/components/logo';
import { Button, Card, Empty, Eyebrow, Field, TxStatus } from '@/components/ui';
import { WalletSetup } from '@/components/wallet-setup';
import { actions } from '@/lib/actions';
import { money, short, toUnits, txUrl } from '@/lib/config';
import { useMerchant, useTokenSetup } from '@/lib/hooks';
import { useTx } from '@/lib/use-tx';

const QUICK = [5, 12.5, 25, 60];

export default function CheckoutPage({ params }: { params: Promise<{ merchant: string }> }) {
  const { merchant } = use(params);
  const valid = isAddress(merchant);
  const m = useMerchant(valid ? (merchant as Address) : undefined);
  const tx = useTx();
  const setup = useTokenSetup(tx.address);
  const [amount, setAmount] = useState('12.50');
  const [paid, setPaid] = useState<{ amount: string; hash?: string }>();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!valid) return <Wrap><Empty>This checkout link is not valid.</Empty></Wrap>;
  if (m.data && !m.data.registered) return <Wrap><Empty>{short(merchant)} is not an Accrue merchant.</Empty></Wrap>;

  return (
    <Wrap>
      <Card className="overflow-hidden p-0 sm:p-0">
        <div className="border-b border-line bg-paper-2 px-6 py-5">
          <Eyebrow>You are paying</Eyebrow>
          <p className="mt-1 font-display text-3xl">{m.data?.name ?? '…'}</p>
          <p className="mt-1 font-mono text-xs text-muted">{merchant}</p>
        </div>
        <div className="px-6 py-6">
          {paid ? (
            <div className="text-center">
              <ShieldCheck className="mx-auto size-10 text-ok" />
              <p className="mt-3 font-display text-3xl">Paid {money(toUnits(paid.amount))}</p>
              <p className="mt-2 text-ink-2">
                On BNB Chain, this payment is a ciphertext. Only you and {m.data?.name} can read the amount.
              </p>
              {paid.hash && (
                <div className="mt-4 flex flex-wrap justify-center gap-3 text-sm">
                  <Link className="font-medium underline decoration-gold decoration-2 underline-offset-4" href={`/receipt/${paid.hash}`}>
                    View your receipt
                  </Link>
                  <a className="underline underline-offset-4" href={txUrl(paid.hash)} target="_blank" rel="noreferrer">
                    BscScan
                  </a>
                </div>
              )}
              <Button variant="ghost" className="mt-6" onClick={() => (setPaid(undefined), tx.reset())}>
                Pay again
              </Button>
            </div>
          ) : !mounted ? null : !tx.address ? (
            <div className="grid gap-4">
              <p className="text-ink-2">Connect a wallet on BSC testnet to pay with confidential test dollars.</p>
              <ConnectButton />
            </div>
          ) : (
            <form
              className="grid gap-5"
              onSubmit={async (e) => {
                e.preventDefault();
                const r = await actions.pay(tx, merchant as Address, toUnits(amount), `Pay ${m.data?.name ?? 'merchant'} (encrypted)`);
                if (r) setPaid({ amount, hash: r.hash });
              }}
            >
              <div className="flex flex-wrap gap-2">
                {QUICK.map((q) => (
                  <button
                    type="button"
                    key={q}
                    onClick={() => setAmount(String(q))}
                    className={`focus-ring rounded-full border px-3 py-1.5 text-sm ${Number(amount) === q ? 'border-gold bg-gold-soft' : 'border-line hover:border-ink/30'}`}
                  >
                    {money(q)}
                  </button>
                ))}
              </div>
              <Field label="Amount" prefix="$" type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
              <p className="flex items-start gap-2 rounded-xl bg-sealed px-3 py-2.5 text-xs text-[#d9d2bf]">
                <Lock className="mt-0.5 size-3.5 shrink-0 text-gold" />
                Your browser encrypts this amount with Zama FHE before it is sent. Accrue only ever handles the ciphertext.
              </p>
              <Button variant="gold" type="submit" disabled={!setup.data?.isOperator} className="py-3 text-base">
                Pay {money(toUnits(amount || '0'))} privately
              </Button>
              {!setup.data?.isOperator && <p className="-mt-2 text-center text-xs text-muted">First get test dollars below — it also authorises Accrue.</p>}
              <TxStatus phase={tx.phase} hash={tx.hash} error={tx.error} />
            </form>
          )}
        </div>
      </Card>
      {mounted && tx.address && !paid && (
        <div className="mt-4">
          <WalletSetup suggested={100} compact />
        </div>
      )}
    </Wrap>
  );
}

function Wrap({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <div className="mb-6 flex items-center justify-center gap-2 text-sm text-muted">
        <LogoMark className="size-5" /> Accrue checkout · confidential payment
      </div>
      {children}
      <p className="mt-6 text-center text-xs text-muted">If you pay more than you hold, an encrypted zero moves instead and the merchant is not credited.</p>
    </div>
  );
}

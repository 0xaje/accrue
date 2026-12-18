'use client';

import { useEffect, useState } from 'react';
import { isAddress, type Address } from 'viem';

import { Sealed } from '@/components/sealed';
import { Badge, Card, Empty, Eyebrow, H1, TextLink } from '@/components/ui';
import { WINDOW_DAYS, short } from '@/lib/config';
import { useMerchant, useMerchants } from '@/lib/hooks';
import { useTx } from '@/lib/use-tx';

export default function AuditorPage() {
  const tx = useTx();
  const merchants = useMerchants();
  const [target, setTarget] = useState<Address>();
  const m = useMerchant(target);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const granted = m.data?.auditors.some((a) => a.toLowerCase() === tx.address?.toLowerCase());

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <Eyebrow>Auditor view</Eyebrow>
      <H1 className="mt-3">Verify a business’s revenue — with its consent.</H1>
      <p className="mt-4 max-w-2xl text-lg text-ink-2">
        An accountant, tax adviser or grant officer reads the same encrypted figures the merchant sees, once the merchant adds their address. Without
        that grant, Zama’s access list refuses the decryption.
      </p>

      <div className="mt-10 grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Card>
          <Eyebrow>Choose a merchant</Eyebrow>
          <ul className="mt-4 grid gap-2">
            {(merchants.data ?? []).map((x) => (
              <li key={x.address}>
                <button
                  onClick={() => setTarget(x.address)}
                  className={`focus-ring w-full rounded-xl border px-3 py-2.5 text-left transition ${target === x.address ? 'border-gold bg-gold-soft' : 'border-line hover:border-ink/30'}`}
                >
                  <span className="block font-medium">{x.name}</span>
                  <span className="font-mono text-xs text-muted">{short(x.address, 6)}</span>
                </button>
              </li>
            ))}
            {merchants.data?.length === 0 && <Empty>No merchants yet.</Empty>}
          </ul>
          <label className="mt-4 block text-sm">
            <span className="text-muted">…or paste an address</span>
            <input
              className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 font-mono text-xs outline-none focus:border-gold"
              placeholder="0x…"
              onChange={(e) => isAddress(e.target.value) && setTarget(e.target.value as Address)}
            />
          </label>
        </Card>

        {!target ? (
          <Empty>Pick a merchant to see their sealed figures.</Empty>
        ) : !m.data ? (
          <Empty>Loading…</Empty>
        ) : (
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-display text-3xl">{m.data.name}</p>
              {mounted && tx.address ? (
                granted ? <Badge tone="ok">You are an auditor here</Badge> : <Badge tone="no">You are not on this merchant’s auditor list</Badge>
              ) : (
                <Badge>Connect to try unsealing</Badge>
              )}
            </div>
            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              <Sealed handle={m.data.rolling} label={`Revenue · last ${WINDOW_DAYS} days`} size="lg" who="the merchant and the auditors they added" />
              <Sealed handle={m.data.lifetime} label="Lifetime revenue" size="lg" who="the merchant and the auditors they added" />
            </div>
            <dl className="mt-6 grid grid-cols-3 gap-4 border-t border-line pt-5 text-sm">
              <div><dt className="text-muted">Customers</dt><dd className="font-display text-2xl">{m.data.payerCount}</dd></div>
              <div><dt className="text-muted">Payments</dt><dd className="font-display text-2xl">{m.data.paymentCount}</dd></div>
              <div><dt className="text-muted">Advances repaid</dt><dd className="font-display text-2xl">{m.data.completedLoans}</dd></div>
            </dl>
            <p className="mt-5 text-xs text-muted">
              Not granted? Pressing Unseal will show the real refusal from the Zama KMS. Merchants add auditors on their <TextLink href="/merchant">desk</TextLink>.
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}

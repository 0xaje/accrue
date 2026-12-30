'use client';

import { BadgeCheck, Clock, Lock, XCircle } from 'lucide-react';
import { formatUnits } from 'viem';
import { use } from 'react';
import { zeroAddress } from 'viem';

import { LogoMark } from '@/components/logo';
import { Card, Empty, Eyebrow } from '@/components/ui';
import { ACCRUE, addrUrl, money, short } from '@/lib/config';
import { useMerchant, useProof } from '@/lib/hooks';

/** Public page a merchant can send to a landlord, supplier or grant officer. Anyone can check it. */
export default function ProofPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const valid = /^\d+$/.test(id) && id !== '0';
  const p = useProof(valid ? BigInt(id) : undefined);
  const m = useMerchant(p.data?.merchant);

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <div className="mb-6 flex items-center justify-center gap-2 text-muted">
        <LogoMark className="size-6" /> Accrue revenue proof
      </div>
      {!valid ? (
        <Empty>That is not a proof number.</Empty>
      ) : p.isLoading ? (
        <Empty>Reading proof #{id} from BNB Chain…</Empty>
      ) : p.isError || !p.data ? (
        <Empty>Proof #{id} does not exist.</Empty>
      ) : (
        <Card>
          <Eyebrow>Proof #{id} · {p.data.purpose}</Eyebrow>
          <p className="mt-3 text-lg text-ink-2">Question</p>
          <p className="font-display text-3xl leading-tight">
            Did {m.data?.name ?? short(p.data.merchant)} earn at least ${formatUnits(p.data.threshold,6)} over the 30 UTC day buckets ending {new Date(p.data.createdAt * 1000).toUTCString()}?
          </p>
          <div
            className={`mt-6 flex items-center gap-4 rounded-2xl border p-5 ${
              !p.data.revealed ? 'border-line' : p.data.result ? 'border-ok/40 bg-ok-soft' : 'border-no/40 bg-no-soft'
            }`}
          >
            {!p.data.revealed ? (
              <Clock className="size-10 text-muted" />
            ) : p.data.result ? (
              <BadgeCheck className="size-10 text-ok" />
            ) : (
              <XCircle className="size-10 text-no" />
            )}
            <div>
              <p className="font-display text-4xl">{!p.data.revealed ? 'Pending' : p.data.result ? 'Yes' : 'No'}</p>
              <p className="text-ink-2">
                {!p.data.revealed
                  ? 'Public decryption is available. On-chain verification is pending.'
                  : 'Signed by the Zama KMS and verified by the Accrue contract on BNB Chain.'}
              </p>
            </div>
          </div>
          <p className="mt-5 flex items-start gap-2 rounded-xl bg-sealed px-4 py-3 text-sm text-[#d9d2bf]">
            <Lock className="mt-0.5 size-4 shrink-0 text-gold" />
            This proof does not publish the underlying revenue. The comparison ran on encrypted data and only this one yes/no was made public.
          </p>
          <dl className="mt-5 grid gap-2 text-[15px]">
            <Row k="Merchant" v={<a className="font-mono text-sm underline" href={addrUrl(p.data.merchant)} target="_blank" rel="noreferrer">{short(p.data.merchant, 6)}</a>} />
            <Row k="Merchant address" v={p.data.merchant} />
          <Row k="Requested for" v={p.data.audience === zeroAddress ? 'Anyone with this link' : short(p.data.audience, 6)} />
            <Row k="Created" v={new Date(p.data.createdAt * 1000).toLocaleString()} />
            <Row k="Contract" v={<a className="font-mono text-sm underline" href={addrUrl(ACCRUE)} target="_blank" rel="noreferrer">{short(ACCRUE, 6)}</a>} />
          </dl>
          <p className="mt-4 text-xs text-muted">
            Answers reflect revenue at the moment the proof was created. Testnet demonstration on BNB Smart Chain testnet.
          </p>
        </Card>
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line/60 pb-2">
      <dt className="text-muted">{k}</dt>
      <dd className="text-right font-medium">{v}</dd>
    </div>
  );
}

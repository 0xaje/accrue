'use client';

import { useQuery } from '@tanstack/react-query';
import { Printer, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { use } from 'react';
import { decodeEventLog, getAddress, isAddress, isHex, type Address, type Hex } from 'viem';
import { useAccount, usePublicClient } from 'wagmi';

import { LogoMark } from '@/components/logo';
import { Sealed } from '@/components/sealed';
import { Button, Card, Empty, Eyebrow } from '@/components/ui';
import { historyClient, paymentTxHash } from '@/lib/accrue-client';
import { ACCRUE, addrUrl, chain, short, txUrl } from '@/lib/config';
import { accrueAbi } from '@/lib/generated';
import { useMerchant } from '@/lib/hooks';

/** `/receipt/<tx hash>` or `/receipt/<merchant>-<payment number>` (the permanent form the app links to). */
function parseRef(ref: string): { hash: Hex } | { merchant: Address; index: number } | null {
  if (isHex(ref) && ref.length === 66) return { hash: ref };
  const m = ref.match(/^(0x[0-9a-fA-F]{40})-(\d{1,12})$/);
  if (m && isAddress(m[1]) && Number(m[2]) > 0) return { merchant: getAddress(m[1]), index: Number(m[2]) };
  return null;
}

export default function ReceiptPage({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = use(params);
  const { address } = useAccount();
  const client = usePublicClient({ chainId: chain.id })!;
  const parsed = parseRef(decodeURIComponent(ref));
  const valid = !!parsed;

  const r = useQuery({
    queryKey: ['receipt', ref],
    enabled: valid,
    queryFn: async () => {
      let merchant: Address, index: number, hash: Hex | undefined;
      if ('hash' in parsed!) {
        // BNB Chain's own endpoint keeps old receipts; free RPCs forget them after a few hours.
        hash = parsed.hash;
        const rc = await historyClient.getTransactionReceipt({ hash });
        const found = rc.logs
          .filter((l) => l.address.toLowerCase() === ACCRUE.toLowerCase())
          .map((l) => {
            try {
              return decodeEventLog({ abi: accrueAbi, data: l.data, topics: l.topics });
            } catch {
              return null;
            }
          })
          .find((ev) => ev?.eventName === 'PaymentReceived');
        if (!found) return null;
        const a = found.args as { merchant: Address; paymentIndex: bigint };
        merchant = a.merchant;
        index = Number(a.paymentIndex);
      } else {
        ({ merchant, index } = parsed!);
      }
      // The record the contract keeps is the source of truth for every field.
      let p: { payer: Address; at: number; blockNumber: bigint | number; firstTime: boolean; amount: Hex };
      try {
        p = (await client.readContract({ address: ACCRUE, abi: accrueAbi, functionName: 'payment', args: [merchant, BigInt(index)] })) as typeof p;
      } catch {
        return null; // no such payment on this contract
      }
      const block = BigInt(p.blockNumber);
      hash ??= await paymentTxHash(merchant, index, block).catch(() => undefined);
      return { merchant, payer: p.payer, paymentIndex: BigInt(index), amount: p.amount, firstTimePayer: p.firstTime, at: Number(p.at), block, hash };
    },
  });
  const m = useMerchant(r.data?.merchant);
  const me = address?.toLowerCase();
  const party = r.data && (me === r.data.merchant.toLowerCase() ? 'merchant' : me === r.data.payer.toLowerCase() ? 'payer' : 'other');

  return (
    <div className="mx-auto max-w-xl px-4 py-12 print:py-0">
      {!valid ? (
        <Empty>That is not a receipt link.</Empty>
      ) : r.isLoading ? (
        <Empty>Reading the payment from BNB Chain…</Empty>
      ) : !r.data ? (
        <Empty>No Accrue payment matches this receipt link.</Empty>
      ) : (
        <Card className="print:border-0">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-2">
              <LogoMark className="size-8" />
              <div>
                <Eyebrow>Confidential receipt</Eyebrow>
                <p className="text-sm text-muted">Payment #{r.data.paymentIndex.toString()}</p>
              </div>
            </div>
            <ShieldCheck className="size-7 text-ok" aria-hidden />
          </div>
          <p className="mt-6 font-display text-3xl">{m.data?.name ?? short(r.data.merchant)}</p>
          <dl className="mt-5 grid gap-3 text-[15px]">
            <Row k="Date" v={new Date(r.data.at * 1000).toLocaleString()} />
            <Row k="Merchant" v={<a className="font-mono text-sm underline" href={addrUrl(r.data.merchant)} target="_blank" rel="noreferrer">{short(r.data.merchant, 6)}</a>} />
            <Row k="Submitted by" v={<a className="font-mono text-sm underline" href={addrUrl(r.data.payer)} target="_blank" rel="noreferrer">{short(r.data.payer, 6)}</a>} />
            <Row k="Network" v={`BNB Smart Chain testnet · block ${r.data.block}`} />
            <Row
              k="Transaction"
              v={
                r.data.hash ? (
                  <a className="font-mono text-sm underline" href={txUrl(r.data.hash)} target="_blank" rel="noreferrer">{short(r.data.hash, 8)}</a>
                ) : (
                  'Looking up…'
                )
              }
            />
          </dl>
          <div className="mt-6 rounded-xl border border-line p-4">
            <Sealed handle={r.data.amount} label="Recorded amount · unseal to verify" format="payment" size="lg" who="the merchant and the customer who paid" />
            <p className="mt-3 text-sm text-ink-2">
              {party === 'other'
                ? 'You are not the merchant or the customer on this payment, so the Zama access list will refuse to open the amount.'
                : party
                  ? `You are the ${party === 'merchant' ? 'merchant' : 'customer'} on this payment, so you can unseal the amount. Nobody else can.`
                  : 'Connect the merchant’s or the customer’s wallet to unseal the amount.'}
            </p>
          </div>
          <div className="mt-6 flex flex-wrap gap-2 print:hidden">
            <Button variant="ghost" onClick={() => window.print()}>
              <Printer className="size-4" /> Print or save as PDF
            </Button>
            <Link href={`/pay/${r.data.merchant}`} className="focus-ring inline-flex items-center rounded-full px-4 py-2.5 text-sm underline">
              Pay this merchant again
            </Link>
          </div>
          <p className="mt-4 text-xs text-muted">Testnet demonstration. The amount is shown only after an unseal in this browser; it is never stored by Accrue.</p>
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

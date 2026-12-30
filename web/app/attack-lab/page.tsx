'use client';

import { Crosshair, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { decodeEventLog, decodeFunctionData, type Address, type Hex } from 'viem';
import { useAccount, usePublicClient } from 'wagmi';

import { ConnectButton } from '@/components/connect-button';
import { Sealed } from '@/components/sealed';
import { Badge, Button, Card, Empty, Eyebrow, H1, TextLink } from '@/components/ui';
import { explainError, fetchActivityLogs, historyClient } from '@/lib/accrue-client';
import { ACCRUE, chain, short, txUrl } from '@/lib/config';
import { accrueAbi } from '@/lib/generated';
import { useLoans, useMerchant, useMerchants } from '@/lib/hooks';

type Outcome = { blocked: boolean | null; detail: string; ref?: string };

function useSimulate() {
  const client = usePublicClient({ chainId: chain.id })!;
  const { address } = useAccount();
  return async (functionName: string, args: readonly unknown[]): Promise<Outcome> => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await client.simulateContract({ address: ACCRUE, abi: accrueAbi, functionName: functionName as any, args: args as any, account: address });
      return { blocked: false, detail: 'The call would have succeeded — please report this.' };
    } catch (e) {
      const name = (e as {cause?: {data?: {errorName?: string}}})?.cause?.data?.errorName;
      const expected = functionName === 'requestAdvance' ? ['LoanOutstanding', 'CooldownActive']
        : functionName === 'pay' ? (args[0] === address ? ['SelfPayment'] : ['SenderNotAllowedToUseHandle', 'InvalidInputProof'])
        : ['InvalidKMSSignatures', 'KMSInvalidSigner', 'SignaturesVerificationFailed'];
      return { blocked: name && expected.includes(name) ? true : null, detail: explainError(e) };
    }
  };
}

function Attack({ n, title, story, children }: { n: number; title: string; story: string; children: React.ReactNode }) {
  return (
    <Card>
      <div className="flex items-start gap-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-sealed font-mono text-sm text-gold">{n}</span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-2xl leading-tight">{title}</p>
          <p className="mt-1 text-ink-2">{story}</p>
          <div className="mt-4">{children}</div>
        </div>
      </div>
    </Card>
  );
}

function Result({ r }: { r?: Outcome }) {
  if (!r) return null;
  return (
    <div className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm ${r.blocked === null ? 'border-line bg-paper-2 text-muted' : r.blocked ? 'border-ok/30 bg-ok-soft text-ok' : 'border-no/30 bg-no-soft text-no'}`}>
      {r.blocked && <ShieldCheck className="mt-0.5 size-4 shrink-0" />}
      <span>
        <b>{r.blocked === null ? 'Inconclusive.' : r.blocked ? 'Expected refusal.' : 'Unexpected success!'}</b> {r.detail}
        {r.ref && (
          <>
            {' '}
            <a className="underline" href={txUrl(r.ref)} target="_blank" rel="noreferrer">original tx</a>
          </>
        )}
      </span>
    </div>
  );
}

export default function AttackLab() {
  const { address } = useAccount();
  const client = usePublicClient({ chainId: chain.id })!;
  const merchants = useMerchants();
  const loans = useLoans();
  const simulate = useSimulate();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const victim = merchants.data?.find((m) => m.address.toLowerCase() !== address?.toLowerCase()) ?? merchants.data?.[0];
  const victimData = useMerchant(victim?.address);
  const loanWithEscrow = loans.data?.find((l) => l.status === 'Active' || l.status === 'Repaid');
  const [r, setR] = useState<Record<number, Outcome | undefined>>({});
  const [busy, setBusy] = useState<number>();

  async function go(n: number, fn: () => Promise<Outcome>) {
    setBusy(n);
    setR((x) => ({ ...x, [n]: undefined }));
    setR((x) => ({ ...x, [n]: undefined }));
    const out = await fn().catch((e) => ({ blocked: null, detail: explainError(e) }));
    setR((x) => ({ ...x, [n]: out }));
    setBusy(undefined);
  }

  // Attack 2: copy a real encrypted payment (handle + proof) from chain and replay it from your wallet.
  async function replay(): Promise<Outcome> {
    const logs = await fetchActivityLogs(client);
    const payLog = [...logs].reverse().find((l) => {
      try {
        return decodeEventLog({ abi: accrueAbi, data: l.data, topics: l.topics }).eventName === 'PaymentReceived';
      } catch {
        return false;
      }
    });
    if (!payLog) return { blocked: null, detail: 'No recent payment on-chain to copy. Make one at a checkout first.' };
    const tx = await historyClient.getTransaction({ hash: payLog.transactionHash });
    const decoded = decodeFunctionData({ abi: accrueAbi, data: tx.input });
    if (decoded.functionName !== 'pay') return { blocked: null, detail: 'That transaction was not a direct payment; try again after one.' };
    const [merchant, handle, proof] = decoded.args as [Address, Hex, Hex];
    if (tx.from.toLowerCase() === address?.toLowerCase() || String(merchant).toLowerCase() === address?.toLowerCase()) return {blocked:null,detail:'Choose an unrelated wallet.'};
    const out = await simulate('pay', [merchant, handle, proof]);
    return { ...out, detail: `Replaying ${short(tx.from)}’s encrypted payment from your wallet: ${out.detail} The input proof is bound to the original sender.`, ref: tx.hash };
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <Eyebrow>Attack lab</Eyebrow>
      <H1 className="mt-3">Try to break Accrue.</H1>
      <p className="mt-4 max-w-2xl text-lg text-ink-2">
        Every attack below runs for real against the contract on BSC testnet from your own wallet. Reverting calls are simulated first, so they cost no
        gas. Decryption attacks go to the Zama KMS and come back refused.
      </p>
      {mounted && !address && (
        <Card className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <p className="text-ink-2">Connect any wallet — ideally one that is <em>not</em> a merchant, lender or auditor here.</p>
          <ConnectButton />
        </Card>
      )}

      <div className="mt-10 grid gap-4">
        <Attack n={1} title="Read a merchant’s revenue" story={`You are a competitor of ${victim?.name ?? 'a merchant'}. Their encrypted revenue handle is public. Unseal it.`}>
          {victimData.data ? <Sealed handle={victimData.data.rolling} label={`${victimData.data.name} · 30-day revenue`} who="the merchant and their auditors, not you" /> : <Empty>No merchant yet.</Empty>}
        </Attack>

        <Attack n={2} title="Replay someone’s encrypted payment" story="Copy a real customer’s encrypted amount and its proof from the chain and submit it as your own payment — or to fake revenue.">
          <Button variant="ink" onClick={() => go(2, replay)} loading={busy === 2} disabled={!address}>
            <Crosshair className="size-4" /> Replay the latest payment
          </Button>
          <Result r={r[2]} />
        </Attack>

        <Attack n={3} title="Pay yourself to inflate revenue" story="Wash trading: a merchant pays their own shop to look bigger to lenders.">
          <Button variant="ink" onClick={() => go(3, () => simulate('pay', [address, `0x${'0'.repeat(64)}`, '0x']))} loading={busy === 3} disabled={!address}>
            <Crosshair className="size-4" /> Pay my own address
          </Button>
          <Result r={r[3]} />
          <p className="mt-2 text-xs text-muted">Distinct funded wallets do not prove independent customers. An unregistered address cannot test self-payment.</p>
        </Attack>

        <Attack n={4} title="Draw twice / skip the queue" story="Ask for a second advance while one is open, or hammer the request button to probe your limit bit by bit.">
          <Button
            variant="ink"
            disabled={!address || !merchants.data?.length}
            loading={busy === 4}
            onClick={() => go(4, () => simulate('requestAdvance', [1n, `0x${'0'.repeat(64)}`, '0x']))}
          >
            <Crosshair className="size-4" /> Request an advance right now
          </Button>
          <Result r={r[4]} />
          <p className="mt-2 text-xs text-muted">One open advance per merchant, plus a per-merchant cooldown between requests. Over-limit requests are not refused — they silently receive an encrypted zero (see advance #1 in the <TextLink href="/evidence">evidence log</TextLink>).</p>
        </Attack>

        <Attack n={5} title="Forge the public answer" story="Submit “approved = true” (or “repaid = true”) with a made-up proof, to unlock funds or a clean record.">
          <Button
            variant="ink"
            disabled={!address || !loans.data?.length}
            loading={busy === 5}
            onClick={() =>
              go(5, async () => {
                // Aim at something still waiting for a public answer, so the forged signature itself is what gets checked.
                const fake = `0x${'ab'.repeat(65)}` as Hex;
                const pending = loans.data!.find((l) => l.status === 'Pending');
                if (pending) {
                  const o = await simulate('revealDecision', [pending.id, true, fake]);
                  return { ...o, detail: `Forging “approved” for advance #${pending.id}: ${o.detail}` };
                }
                const active = loans.data!.find((l) => l.status === 'Active');
                if (active) {
                  const o = await simulate('finalizeSettlement', [active.id, true, fake]);
                  return { ...o, detail: `Claiming advance #${active.id} is repaid with a forged proof: ${o.detail}` };
                }
                const count = Number(await client.readContract({ address: ACCRUE, abi: accrueAbi, functionName: 'proofCount' }));
                for (let id = count; id >= 1; id--) {
                  const info = (await client.readContract({ address: ACCRUE, abi: accrueAbi, functionName: 'proofInfo', args: [BigInt(id)] })) as readonly unknown[];
                  if (info[4]) continue; // already revealed
                  const o = await simulate('revealProof', [BigInt(id), true, fake]);
                  return { ...o, detail: `Forging “yes” for revenue proof #${id}: ${o.detail}` };
                }
                return {
                  blocked: null,
                  detail:
                    'Nothing is waiting for a public answer right now (no pending decision, open advance or unrevealed proof), so there is nothing to forge. Request an advance or a revenue proof, then try again; contract tests cover this case too.',
                };
              })
            }
          >
            <Crosshair className="size-4" /> Submit a forged proof
          </Button>
          <Result r={r[5]} />
        </Attack>

        <Attack n={6} title="Lender reconstructs sales from repayments" story="If the lender saw each 20% repayment, they could multiply by five. Try to unseal the repayment escrow as the lender (or anyone but the merchant).">
          {loanWithEscrow ? <Sealed handle={loanWithEscrow.escrow} label={`Advance #${loanWithEscrow.id} · repayment escrow`} who="only the merchant, not even the lender" /> : <Empty>No active advance yet.</Empty>}
        </Attack>
      </div>

      <Card tone="gold" className="mt-10">
        <p className="font-display text-2xl">What is not hidden, honestly</p>
        <p className="mt-2 text-ink-2">
          Addresses, timing, customer counts and the one-bit answers are public by design. A watcher can tell a shop is busy — not how much it earns. The
          full list is in docs/PRIVACY.md in the repository.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge tone="ok">34 contract tests incl. these attacks</Badge>
          <Badge tone="ok">Recorded on BSC testnet</Badge>
        </div>
      </Card>
    </div>
  );
}

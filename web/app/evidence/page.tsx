import { CheckCircle2, ExternalLink, ShieldX } from 'lucide-react';

import { Badge, Card, Eyebrow, H1 } from '@/components/ui';
import { addrUrl, txUrl } from '@/lib/config';
import { deployment, evidence } from '@/lib/generated';

export const metadata = { title: 'Evidence' };

type Step = { step: string; tx?: string; value?: string };

export default function EvidencePage() {
  const steps = ((evidence as { steps?: Step[] } | null)?.steps ?? []) as Step[];
  const txs = steps.filter((s) => s.tx).length;
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <Eyebrow>Evidence · recorded on BSC testnet</Eyebrow>
      <H1 className="mt-3">One full run, every step on-chain.</H1>
      <p className="mt-4 text-lg text-ink-2">
        This log was written by <code className="font-mono text-sm">contracts/scripts/testnet-e2e.mjs</code> as it ran: real wallets, real Zama
        encryption and KMS decryption, real transactions. Values are what each role saw when it unsealed. Refusals are the KMS’s own words.
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Badge tone="gold">{txs} transactions</Badge>
        <Badge>{steps.length} steps</Badge>
        <a href={addrUrl(deployment.accrue)} target="_blank" rel="noreferrer">
          <Badge tone="info">
            Accrue {deployment.accrue.slice(0, 10)}… <ExternalLink className="size-3" />
          </Badge>
        </a>
      </div>

      <Card className="mt-8 p-0 sm:p-0">
        <ol className="divide-y divide-line">
          {steps.map((s, i) => {
            const refused = /refused|not entitled/i.test(s.step + (s.value ?? ''));
            const attack = /attack/i.test(s.step);
            return (
              <li key={i} className="grid grid-cols-[2rem_1fr] gap-3 px-5 py-4">
                <span className="pt-0.5 font-mono text-xs text-muted">{String(i + 1).padStart(2, '0')}</span>
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2">
                    {refused ? <ShieldX className="size-4 text-ok" /> : <CheckCircle2 className="size-4 text-ok" />}
                    <span className={attack ? 'font-medium' : ''}>{s.step}</span>
                    {attack && <Badge tone="no">attack</Badge>}
                  </p>
                  {s.value && (
                    <p className={`mt-1 break-all font-mono text-xs ${refused ? 'text-no' : 'text-ink-2'}`}>{refused ? s.value : `→ ${s.value}`}</p>
                  )}
                  {s.tx && (
                    <a className="mt-1 inline-flex items-center gap-1 font-mono text-xs text-muted underline hover:text-ink" href={txUrl(s.tx)} target="_blank" rel="noreferrer">
                      {s.tx.slice(0, 20)}… <ExternalLink className="size-3" />
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </Card>
      <p className="mt-4 text-sm text-muted">
        Step “run resumed” is kept on purpose: the first run stopped because the script had not authorised Accrue for the merchant’s wallet. The script
        was fixed and the run finished from the same loan.
      </p>
    </div>
  );
}

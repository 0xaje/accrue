import Link from 'next/link';
import { ACCRUE, addrUrl, TOKEN } from '@/lib/config';

import { LogoMark } from './logo';

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t-2 border-line">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 text-[17px] leading-relaxed text-ink sm:grid-cols-3 sm:px-6">
        <div className="flex items-start gap-3">
          <LogoMark className="size-9 shrink-0" />
          <div>
            <p className="font-bold">Accrue: confidential revenue-based credit</p>
            <p className="mt-1 font-medium text-ink-2">
              A testnet demonstration for the BNB Privacy Hackathon 2026, Zama track. No real money.
            </p>
          </div>
        </div>
        <div>
          <p className="font-bold">Built with</p>
          <ul className="mt-1 space-y-0.5 font-medium">
            <li>
              Built on{' '}
              <a className="font-bold underline decoration-gold decoration-2 underline-offset-4" href="https://www.bnbchain.org" target="_blank" rel="noreferrer">
                BNB Chain
              </a>{' '}
              (BSC testnet)
            </li>
            <li>
              Encrypted with{' '}
              <a className="font-bold underline decoration-gold decoration-2 underline-offset-4" href="https://www.zama.org" target="_blank" rel="noreferrer">
                Zama FHEVM
              </a>
            </li>
            <li>
              Confidential tokens by{' '}
              <a
                className="font-bold underline decoration-gold decoration-2 underline-offset-4"
                href="https://github.com/OpenZeppelin/openzeppelin-confidential-contracts"
                target="_blank"
                rel="noreferrer"
              >
                OpenZeppelin
              </a>
            </li>
          </ul>
        </div>
        <div>
          <p className="font-bold">Contracts</p>
          <ul className="mt-1 space-y-0.5 font-medium">
            <li>
              Accrue{' '}
              <a className="font-mono text-[15px] font-bold underline underline-offset-4" href={addrUrl(ACCRUE)} target="_blank" rel="noreferrer">
                {ACCRUE.slice(0, 8)}…{ACCRUE.slice(-6)}
              </a>
            </li>
            <li>
              cUSDCMock{' '}
              <a className="font-mono text-[15px] font-bold underline underline-offset-4" href={addrUrl(TOKEN)} target="_blank" rel="noreferrer">
                {TOKEN.slice(0, 8)}…{TOKEN.slice(-6)}
              </a>
            </li>
          </ul>
        </div>
      </div>
      <nav aria-label="Technical resources" className="mx-auto flex max-w-6xl flex-wrap gap-x-6 gap-y-3 border-t border-line px-4 py-6 text-sm underline underline-offset-4 sm:px-6">
        <Link href="/evidence">Loan evidence</Link>
        <Link href="/verified">Verified sales pilot</Link>
        <Link href="/attack-lab">Privacy tests</Link>
        <Link href="/public">Public ledger</Link>
        <a href="https://github.com/0xaje/accrue">GitHub</a>
      </nav>
    </footer>
  );
}

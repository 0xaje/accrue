import { LEGACY } from '@/lib/config';
import type { Metadata, Viewport } from 'next';
import { Instrument_Serif, Inter_Tight, JetBrains_Mono } from 'next/font/google';

import { SiteHeader } from '@/components/site-header';
import { SiteFooter } from '@/components/site-footer';

import './globals.css';
import { Providers } from './providers';

const serif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--font-serif' });
const ui = Inter_Tight({ subsets: ['latin'], variable: '--font-ui' });
const code = JetBrains_Mono({ subsets: ['latin'], variable: '--font-code' });

export const metadata: Metadata = {
  title: { default: 'Accrue — borrow against your sales, privately', template: '%s · Accrue' },
  description:
    'Confidential revenue-based credit on BNB Chain. Get paid in encrypted stablecoins, qualify for an advance without showing your books, and repay automatically from each sale. Built with Zama FHEVM.',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f6f2e8' },
    { media: '(prefers-color-scheme: dark)', color: '#0d0c09' },
  ],
};

// Sets the theme before first paint so there is no flash.
const themeScript = `try{var t=localStorage.getItem('accrue-theme');if(!t){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${serif.variable} ${ui.variable} ${code.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {/* Local development only: a test wallet for browser checks without an extension. Never in production builds. */}
        {process.env.NODE_ENV === 'development' && process.env.ACCRUE_DEV_WALLET === '1' && <script src="/api/dev-wallet?script" />}
      </head>
      <body className="grain bg-paper text-ink">
        <Providers>
          <SiteHeader />
          {LEGACY && <aside className="bg-gold-soft px-4 py-2 text-center text-sm text-gold-ink">Archived v1 testnet · read-only. Its lenders can read changing debt. The replay uses the separate v2 deployment. <a className="underline" href="/judge">Replay the demo</a></aside>}
          <main className="min-h-[calc(100dvh-8rem)] overflow-x-clip">{children}</main>
          <SiteFooter />
        </Providers>
      </body>
    </html>
  );
}

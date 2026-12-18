'use client';

import { Download, Printer } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

import { LogoMark } from './logo';
import { Button } from './ui';

/** A counter card: the merchant prints it, customers scan it and pay privately. */
export function PayQr({ link, name }: { link: string; name: string }) {
  const [svg, setSvg] = useState('');
  const [png, setPng] = useState('');
  useEffect(() => {
    const opts = { margin: 1, color: { dark: '#17150F', light: '#FFFFFF' }, errorCorrectionLevel: 'M' as const };
    QRCode.toString(link, { ...opts, type: 'svg' }).then(setSvg);
    QRCode.toDataURL(link, { ...opts, width: 1024 }).then(setPng);
  }, [link]);

  function printCard() {
    const safe = name.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
    const w = window.open('', '_blank', 'width=480,height=640');
    if (!w) return;
    w.document.write(`<!doctype html><title>${safe} · pay privately</title>
      <body style="font-family:system-ui,sans-serif;text-align:center;padding:32px;color:#17150F">
      <h1 style="margin:0 0 4px;font-size:28px">${safe}</h1>
      <p style="margin:0 0 20px;font-size:16px">Scan to pay privately with Accrue</p>
      <img src="${png}" style="width:320px;height:320px" alt="QR code"/>
      <p style="font-size:13px;margin-top:16px">Your amount is encrypted with Zama FHE on BNB Chain.<br/>Testnet demonstration.</p>
      <script>onload=()=>{print()}</script></body>`);
    w.document.close();
  }

  return (
    <div className="mt-4 flex flex-wrap items-center gap-5 rounded-2xl border border-line bg-paper p-4">
      <div className="relative size-40 shrink-0 overflow-hidden rounded-xl bg-white p-1.5 [&_svg]:size-full" aria-label="QR code for your checkout link">
        <div dangerouslySetInnerHTML={{ __html: svg }} />
        <span className="absolute left-1/2 top-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white">
          <LogoMark className="size-7" />
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-medium">Take payments at the counter</p>
        <p className="mt-1 text-sm text-ink-2">Print this card. Customers scan it with their phone wallet and pay; you see each payment here, sealed.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="ghost" onClick={printCard} disabled={!png}>
            <Printer className="size-4" /> Print counter card
          </Button>
          <a
            href={png}
            download="accrue-pay-qr.png"
            className="focus-ring inline-flex items-center gap-2 rounded-full border border-line px-4 py-2.5 text-sm font-medium hover:border-ink/40"
          >
            <Download className="size-4" /> PNG
          </a>
        </div>
      </div>
    </div>
  );
}

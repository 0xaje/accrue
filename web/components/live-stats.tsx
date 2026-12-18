'use client';

import { useLoans, useMerchants, useOffers } from '@/lib/hooks';

export function LiveStats() {
  const merchants = useMerchants();
  const offers = useOffers();
  const loans = useLoans();
  const l = loans.data ?? [];
  const stats = [
    { label: 'Merchants', value: merchants.data?.length },
    { label: 'Payments (all encrypted)', value: merchants.data?.reduce((s, m) => s + m.paymentCount, 0) },
    { label: 'Lender offers', value: offers.data?.length },
    { label: 'Advances requested', value: loans.data ? l.length : undefined },
    { label: 'Repaid in full', value: loans.data ? l.filter((x) => x.status === 'Repaid').length : undefined },
  ];
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-5">
      {stats.map((s) => (
        <div key={s.label} className="bg-card px-4 py-5">
          <dt className="text-xs text-muted">{s.label}</dt>
          <dd className="mt-1 font-display text-3xl tabular-nums">{s.value ?? <span className="inline-block h-7 w-8 animate-pulse rounded bg-paper-2" />}</dd>
        </div>
      ))}
    </dl>
  );
}

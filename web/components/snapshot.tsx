'use client';
import { useAccount, useReadContract } from 'wagmi';
import type { Address } from 'viem';
import { ACCRUE, chain, LEGACY } from '@/lib/config';
import { accrueAbi } from '@/lib/generated';
import { Sealed } from './sealed';

export function Snapshot({merchant}:{merchant?:Address}) {
  const { address } = useAccount();
  const snapshot = useReadContract({address:ACCRUE, abi:accrueAbi,chainId:chain.id,
    functionName:'auditorSnapshot',args:merchant && address ? [merchant,address] : undefined,
    query:{enabled:!!merchant && !!address && !LEGACY,refetchInterval:15000}});
  if (LEGACY) return <p>Archived v1 grants covered changing totals. V2 shares individual snapshots.</p>;
  if (!address) return <p>Connect the auditor wallet to view a grant.</p>;
  if (!snapshot.data) return <p>{snapshot.isError?'Snapshot unavailable':'Checking snapshot…'}</p>;
  const [handle,at] = snapshot.data;
  if (!at) return <p>No snapshot shared with this wallet.</p>;
  return <Sealed label={'30-day snapshot · '+new Date(Number(at)*1000).toUTCString()} handle={handle} who="merchant and recipients of this snapshot" />;
}

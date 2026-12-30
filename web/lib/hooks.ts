'use client';

import { useQuery } from '@tanstack/react-query';
import type { Address, Hex } from 'viem';
import { usePublicClient } from 'wagmi';

import { ACCRUE, LOAN_STATUS, TOKEN, chain, tokenAbi, type LoanStatus } from './config';
import { accrueAbi } from './generated';

async function batchRead<T,R>(items:readonly T[], read:(item:T)=>Promise<R>) {
  const results:R[] = [];
  for (let i=0; i<items.length; i+=6) results.push(...await Promise.all(items.slice(i,i+6).map(read)));
  return results;
}

const base = { address: ACCRUE, abi: accrueAbi } as const;

export type Merchant = {
  address: Address;
  registered: boolean;
  name: string;
  payerCount: number;
  paymentCount: number;
  completedLoans: number;
  activeLoanId: bigint;
  lastApplicationAt: number;
  rolling: Hex;
  lifetime: Hex;
  auditors: readonly Address[];
};

export type Offer = {
  id: bigint;
  lender: Address;
  active: boolean;
  advanceBps: number;
  repayBps: number;
  feeBps: number;
  minPayers: number;
  termDays: number;
  minRevenue: bigint;
  maxAdvance: bigint;
  label: string;
  liquidity: Hex;
};

export type Loan = {
  id: bigint;
  merchant: Address;
  offerId: bigint;
  status: LoanStatus;
  openedAt: number;
  lenderClaimed: boolean;
  milestonesReached: number;
  pendingMilestonePct: number;
  requested: Hex;
  principal: Hex;
  owed: Hex;
  escrow: Hex;
  approved: Hex;
  settled: Hex;
  milestone: Hex;
};

function useClient() {
  return usePublicClient({ chainId: chain.id })!;
}

export function useMerchant(address?: Address) {
  const client = useClient();
  return useQuery({
    queryKey: ['merchant', address],
    enabled: !!address,
    refetchInterval: 12_000,
    queryFn: async (): Promise<Merchant> => {
      const [info, handles, auditors] = await Promise.all([
        client.readContract({ ...base, functionName: 'merchantInfo', args: [address!] }),
        client.readContract({ ...base, functionName: 'revenueHandles', args: [address!] }),
        client.readContract({ ...base, functionName: 'auditorsOf', args: [address!] }),
      ]);
      const [registered, name, payerCount, paymentCount, completedLoans, activeLoanId, lastApplicationAt] = info;
      return {
        address: address!,
        registered,
        name,
        payerCount: Number(payerCount),
        paymentCount: Number(paymentCount),
        completedLoans: Number(completedLoans),
        activeLoanId,
        lastApplicationAt: Number(lastApplicationAt),
        rolling: handles[0],
        lifetime: handles[1],
        auditors,
      };
    },
  });
}

export function useMerchants() {
  const client = useClient();
  return useQuery({
    queryKey: ['merchants'],
    refetchInterval: 20_000,
    queryFn: async () => {
      const list = await client.readContract({ ...base, functionName: 'merchants' });
      return batchRead(list, async (a) => {
          const [registered, name, payerCount, paymentCount, completedLoans, activeLoanId] = await client.readContract({
            ...base,
            functionName: 'merchantInfo',
            args: [a],
          });
          return { address: a, registered, name, payerCount: Number(payerCount), paymentCount: Number(paymentCount), completedLoans: Number(completedLoans), activeLoanId };
        });
    },
  });
}

export function useOffers(only?: readonly bigint[]) {
  const client = useClient();
  return useQuery({
    queryKey: ['offers',only?.map(String)],
    enabled: only===undefined || only.length>0,
    refetchInterval: 15_000,
    queryFn: async (): Promise<Offer[]> => {
      const n = await client.readContract({ ...base, functionName: 'offerCount' });
      const ids = only ? [...new Set(only)].filter(id=>id>0n&&id<=n) : Array.from({ length: Number(n) }, (_, i) => BigInt(i + 1));
      return batchRead(ids, async (id) => {
          const [o, liquidity] = await Promise.all([
            client.readContract({ ...base, functionName: 'offer', args: [id] }),
            client.readContract({ ...base, functionName: 'offerLiquidity', args: [id] }),
          ]);
          const [lender, active, advanceBps, repayBps, feeBps, minPayers, termDays, minRevenue, maxAdvance, label] = o;
          return { id, lender, active, advanceBps, repayBps, feeBps, minPayers, termDays, minRevenue, maxAdvance, label, liquidity };
        });
    },
  });
}

export function useLoans(merchant?:Address, page?:number) {
  const client = useClient();
  return useQuery({
    queryKey: ['loans',merchant,page],
    refetchInterval: 12_000,
    queryFn: async (): Promise<Loan[]> => {
      const ids:bigint[]=[];
      if(merchant)ids.push(...await client.readContract({...base,functionName:'loansOf',args:[merchant]}));
      else {
        const total=await client.readContract({...base,functionName:'loanCount'});
        const end=total-BigInt((page??0)*8);
        for(let i=page===undefined||end<8n?1n:end-7n;i<=end;i++)ids.push(i);
      }
      const loans = await batchRead(ids, async (id) => {
          const [info, h] = await Promise.all([
            client.readContract({ ...base, functionName: 'loanInfo', args: [id] }),
            client.readContract({ ...base, functionName: 'loanHandles', args: [id] }),
          ]);
          const [merchant, offerId, status, openedAt, lenderClaimed, milestonesReached, pendingMilestonePct] = info;
          const [requested, principal, owed, escrow, approved, settled, milestone] = h;
          return {
            id,
            merchant,
            offerId,
            status: LOAN_STATUS[status],
            openedAt: Number(openedAt),
            lenderClaimed,
            milestonesReached,
            pendingMilestonePct,
            requested,
            principal,
            owed,
            escrow,
            approved,
            settled,
            milestone,
          } satisfies Loan;
        });
      return loans.reverse();
    },
  });
}

export function useTokenSetup(account?: Address) {
  const client = useClient();
  return useQuery({
    queryKey: ['token-setup', account],
    enabled: !!account,
    refetchInterval: 15_000,
    queryFn: async () => {
      const [isOperator, balanceHandle] = await Promise.all([
        client.readContract({ address: TOKEN, abi: tokenAbi, functionName: 'isOperator', args: [account!, ACCRUE] }),
        client.readContract({ address: TOKEN, abi: tokenAbi, functionName: 'confidentialBalanceOf', args: [account!] }),
      ]);
      return { isOperator, balanceHandle };
    },
  });
}

export const bps = (b: number) => `${(b / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`;
export const MILESTONES = [
  { pct: 2_500, bit: 1, label: '25%' },
  { pct: 5_000, bit: 2, label: '50%' },
  { pct: 7_500, bit: 4, label: '75%' },
] as const;

export type Proof = {
  id: bigint;
  merchant: Address;
  audience: Address;
  threshold: bigint;
  createdAt: number;
  revealed: boolean;
  result: boolean;
  purpose: string;
  answer: Hex;
};

async function readProof(client: ReturnType<typeof useClient>, id: bigint): Promise<Proof> {
  const p = (await client.readContract({ address: ACCRUE, abi: accrueAbi, functionName: 'proofInfo', args: [id] })) as readonly unknown[];
  return {
    id,
    merchant: p[0] as Address,
    audience: p[1] as Address,
    threshold: p[2] as bigint,
    createdAt: Number(p[3]),
    revealed: p[4] as boolean,
    result: p[5] as boolean,
    purpose: p[6] as string,
    answer: p[7] as Hex,
  };
}

/** Revenue proofs a merchant has issued, newest first. */
export function useProofs(merchant?: Address) {
  const client = useClient();
  return useQuery({
    queryKey: ['proofs', merchant],
    enabled: !!merchant,
    refetchInterval: 15_000,
    queryFn: async () => {
      const ids = (await client.readContract({ address: ACCRUE, abi: accrueAbi, functionName: 'proofsOf', args: [merchant!] })) as readonly bigint[];
      return batchRead([...ids].reverse(), id => readProof(client,id));
    },
  });
}

export function useProof(id?: bigint) {
  const client = useClient();
  return useQuery({
    queryKey: ['proof', id?.toString()],
    enabled: id !== undefined,
    refetchInterval: 10_000,
    queryFn: () => readProof(client, id!),
  });
}

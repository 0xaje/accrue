'use client';

import { useQuery } from '@tanstack/react-query';
import { useZamaSDK } from '@zama-fhe/react-sdk';
import { useRef, useCallback, useEffect, useState } from 'react';
import type { Address, Hex, PublicClient } from 'viem';
import { useAccount, usePublicClient } from 'wagmi';

import { paymentTxHash } from './accrue-client';
import { ACCRUE, chain } from './config';
import { accrueAbi } from './generated';

export type Payment = {
  index: number; // payment number, starting at 1
  merchant: Address;
  payer: Address;
  amount: Hex; // ciphertext handle; readable by the merchant, the payer and nobody else
  firstTimePayer: boolean;
  hash?: Hex; // transaction, found from the recorded block; undefined only if that lookup failed
  block: bigint;
  at: number; // unix seconds
};

const hashes = new Map<string, Hex>(); // payments never change, so each transaction is looked up once
const PAGE = 200n;

/** Every payment a merchant received, newest first, read from the records the contract keeps. */
export async function readPayments(client: PublicClient, merchant: Address, limit?: number): Promise<Payment[]> {
  const info = (await client.readContract({ address: ACCRUE, abi: accrueAbi, functionName: 'merchantInfo', args: [merchant] })) as readonly unknown[];
  const count = BigInt(info[3] as bigint);
  const out: Payment[] = [];
  for (let from = limit && count > BigInt(limit) ? count - BigInt(limit) + 1n : 1n; from <= count; from += PAGE) {
    const page = (await client.readContract({ address: ACCRUE, abi: accrueAbi, functionName: 'paymentsOf', args: [merchant, from, PAGE] })) as readonly {
      payer: Address;
      at: number;
      blockNumber: bigint | number;
      firstTime: boolean;
      amount: Hex;
    }[];
    page.forEach((p, i) => {
      const index = Number(from) + i;
      out.push({ index, merchant, payer: p.payer, amount: p.amount, firstTimePayer: p.firstTime, block: BigInt(p.blockNumber), at: Number(p.at), hash: hashes.get(`${merchant}-${index}`) });
    });
  }
  const missing = out.filter((p) => !p.hash);
  for (let i = 0; i < missing.length; i += 6) {
    await Promise.all(
      missing.slice(i, i + 6).map(async (p) => {
        try {
          p.hash = await paymentTxHash(merchant, p.index, p.block);
          if (p.hash) hashes.set(`${merchant}-${p.index}`, p.hash);
        } catch {}
      }),
    );
  }
  return out.reverse();
}

/** All confidential payments to a merchant, newest first. */
export function usePayments(merchant?: Address, limit?: number) {
  const client = usePublicClient({ chainId: chain.id })!;
  return useQuery({
    queryKey: ['payments', merchant, limit],
    enabled: !!merchant,
    refetchInterval: 20_000,
    queryFn: () => readPayments(client, merchant!, limit),
  });
}

/** Unseal many handles with one permit and one relayer request. Resets when the account or network changes. */
export function useBulkUnseal(contract: Address = ACCRUE) {
  const sdk = useZamaSDK();
  const { address, chainId } = useAccount();
  const generation = useRef(0);
  const [values, setValues] = useState<Record<string, bigint>>({});
  const [state, setState] = useState<'idle' | 'working' | 'done' | 'error'>('idle');
  const [error, setError] = useState<string>();
  useEffect(() => {
    generation.current++;
    setValues({});
    setState('idle');
  }, [address, chainId, contract]);
  const unseal = useCallback(
    async (handles: Hex[]) => {
      const current = ++generation.current;
      const todo = handles.filter((h) => values[h] === undefined);
      if (!todo.length) return values;
      setState('working');
      setError(undefined);
      try {
        const res: Record<string, bigint> = {};
        for (let i = 0; i < todo.length; i += 16) {
          if (current !== generation.current) return {};
          Object.assign(res, await sdk.decryption.decryptValues(todo.slice(i,i+16).map(h => ({encryptedValue:h,contractAddress:contract}))));
        }
        const next = { ...values };
        for (const h of todo) {
          const v = res[h] ?? res[h.toLowerCase()];
          if (v !== undefined) next[h] = BigInt(v);
        }
        if (current !== generation.current) return {};
        setValues(next);
        setState('done');
        return next;
      } catch (e) {
        if (current !== generation.current) return {};
        setError((e as Error).message.split('\n')[0]);
        setState('error');
        return values;
      }
    },
    [contract, sdk, values],
  );
  return { values, unseal, state, error };
}

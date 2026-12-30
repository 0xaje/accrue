'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useZamaSDK } from '@zama-fhe/react-sdk';
import { useCallback, useRef, useState, useSyncExternalStore } from 'react';
import type { Abi, Address, Hex } from 'viem';
import { useAccount, usePublicClient, useSwitchChain, useWriteContract } from 'wagmi';

import { explainError } from './accrue-client';
import { LEGACY, ACCRUE, RECEIPT_TIMEOUT_MS, chain } from './config';

export type Phase = 'idle' | 'encrypting' | 'signing' | 'mining' | 'revealing' | 'done' | 'error';

export type ActivityItem = { id: string; at: number; label: string; hash?: Hex; ok: boolean; note?: string; account?: Address };

// Tiny session activity store (persists in localStorage, per browser), kept per contract address so a
// different deployment never shows another contract's transactions.
const KEY = `accrue-activity-${ACCRUE.toLowerCase()}`;
let items: ActivityItem[] = [];
const NONE: ActivityItem[] = [];
const listeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  try {
    items = JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch {
    items = [];
  }
}
function push(item: ActivityItem) {
  items = [item, ...items].slice(0, 60);
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {}
  listeners.forEach((l) => l());
}
export function clearActivity() {
  items = [];
  try {
    localStorage.removeItem(KEY);
  } catch {}
  listeners.forEach((l) => l());
}
export function useActivity() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => items,
    () => NONE,
  );
}

type Call = { address: Address; abi: Abi | readonly unknown[]; functionName: string; args?: readonly unknown[] };

/** Runs one user action end to end and exposes a phase for the UI. */
export function useTx() {
  const sdk = useZamaSDK();
  const { address, chainId } = useAccount();
  const client = usePublicClient({ chainId: chain.id });
  const { writeContractAsync } = useWriteContract();
  const { switchChainAsync } = useSwitchChain();
  const qc = useQueryClient();
  const [phase, setPhase] = useState<Phase>('idle');
  const [hash, setHash] = useState<Hex>();
  const [error, setError] = useState<string>();
  const hashRef = useRef<Hex | undefined>(undefined);

  const ensureChain = useCallback(async () => {
    if (chainId !== chain.id) await switchChainAsync({ chainId: chain.id });
  }, [chainId, switchChainAsync]);

  /** Send one contract call and wait for it to be mined. */
  const send = useCallback(
    async (call: Call) => {
      await ensureChain();
      setPhase('signing');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const h = await writeContractAsync({ ...(call as any), chainId: chain.id });
      setHash(h);
      hashRef.current = h;
      setPhase('mining');
      const receipt = await client!.waitForTransactionReceipt({ hash: h, timeout: RECEIPT_TIMEOUT_MS }).catch(() => {
        throw new Error(`Sent, but BSC testnet has not mined it after ${RECEIPT_TIMEOUT_MS / 1000} s. Check the transaction on BscScan before trying again.`);
      });
      if (receipt.status !== 'success') throw new Error('Transaction reverted on-chain');
      return { hash: h, receipt };
    },
    [client, ensureChain, writeContractAsync],
  );

  /** Wrap a multi-step action. `fn` receives helpers and returns an optional note for the activity log. */
  const run = useCallback(
    async <T,>(label: string, fn: (h: { send: typeof send; setPhase: typeof setPhase }) => Promise<T>) => {
      setError(undefined);
      setHash(undefined);
      hashRef.current = undefined;
      try {
        if (!address) throw new Error('Connect a wallet first.');
        if (LEGACY) throw new Error('Archived testnet. Open the judge replay or connect a v2 deployment.');
        const version = await client!.readContract({address: ACCRUE, abi: [{type:'function', name:'VERSION', stateMutability:'view', inputs:[], outputs:[{type:'uint256'}]}] as const, functionName:'VERSION'});
        if (version !== 2n) throw new Error('Unsupported deployment.');
        const result = await fn({ send, setPhase });
        setPhase('done');
        push({ id: crypto.randomUUID(), at: Date.now(), label, hash: hashRef.current, ok: true, account: address });
        await qc.invalidateQueries();
        return result;
      } catch (e) {
        const msg = explainError(e);
        setError(msg);
        setPhase('error');
        push({ id: crypto.randomUUID(), at: Date.now(), label, hash: hashRef.current, ok: false, note: msg, account: address });
        return undefined;
      }
    },
    [address, qc, send, client],
  );

  return { sdk, address, client, run, send, phase, setPhase, hash, error, reset: () => (setPhase('idle'), setError(undefined)) };
}

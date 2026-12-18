'use client';

import { Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAccount, useConnect, useDisconnect, useSwitchChain } from 'wagmi';

import { chain, short } from '@/lib/config';

import { Button } from './ui';

export function ConnectButton() {
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return <Button variant="ghost" disabled>Wallet</Button>;

  if (!isConnected) {
    const injected = connectors[0];
    return (
      <Button variant="gold" loading={isPending} onClick={() => injected && connect({ connector: injected, chainId: chain.id })}>
        <Wallet className="size-4" /> Connect
      </Button>
    );
  }
  if (chainId !== chain.id) {
    return (
      <Button variant="danger" onClick={() => switchChain({ chainId: chain.id })}>
        Switch to BSC testnet
      </Button>
    );
  }
  return (
    <Button variant="ghost" onClick={() => disconnect()} title="Disconnect">
      <span className="size-2 rounded-full bg-ok" aria-hidden />
      <span className="whitespace-nowrap font-mono text-xs">{short(address, 3)}</span>
    </Button>
  );
}

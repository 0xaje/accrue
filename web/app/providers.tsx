'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ZamaProvider } from '@zama-fhe/react-sdk';
import { createConfig as createZamaConfig } from '@zama-fhe/react-sdk/wagmi';
import { bscTestnet as fheBscTestnet, type FheChain } from '@zama-fhe/sdk/chains';
import { web } from '@zama-fhe/sdk/web';
import { useState, type ReactNode } from 'react';
import { WagmiProvider, createConfig } from 'wagmi';
import { injected } from 'wagmi/connectors';

import { RPC_URL, chain, rpcTransport } from '@/lib/config';

export const wagmiConfig = createConfig({
  chains: [chain],
  connectors: [injected()],
  transports: { [chain.id]: rpcTransport() },
  ssr: true,
});

// Zama's shared BSC testnet relayer needs no API key (SDK network presets, v3.9.2).
const fheChain = { ...fheBscTestnet, network: RPC_URL } as const satisfies FheChain;

const zamaConfig = createZamaConfig({
  chains: [fheChain],
  wagmiConfig,
  relayers: { [fheChain.id]: web() },
});

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, staleTime: 8_000 } } }),
  );
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <ZamaProvider config={zamaConfig}>{children}</ZamaProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}

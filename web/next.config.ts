import type { NextConfig } from 'next';

// COOP/COEP let the Zama FHE WASM runtime use threads in the browser (faster encryption).
// "credentialless" keeps third-party fetches (relayer, RPC) working without CORP headers.
const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Cross-Origin-Embedder-Policy', value: 'credentialless' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
  serverExternalPackages: ['@zama-fhe/sdk'],
  // The repo keeps one concise AGENTS.md at the root; don't generate another here.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;

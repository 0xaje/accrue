import { NextResponse } from 'next/server';
import { createWalletClient, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

import { RPC_URL, chain, rpcTransport } from '@/lib/config';

export const runtime = 'nodejs';

/**
 * DEVELOPMENT ONLY test wallet for browser end-to-end checks without a wallet extension.
 * The browser shim forwards signing requests here; keys stay in this local server process.
 * Refuses to run unless NODE_ENV is development AND the request comes from localhost.
 */
function allowed(req: Request) {
  if (process.env.NODE_ENV !== 'development' || !process.env.ACCRUE_DEV_WALLETS) return false;
  const host = new URL(req.url).hostname;
  return host === 'localhost' || host === '127.0.0.1';
}

// Keys arrive only through the dev launcher's process environment (scripts/dev.mjs), never from a bundled file.
function wallet(role: string) {
  const keys = JSON.parse(process.env.ACCRUE_DEV_WALLETS ?? '{}') as Record<string, Hex>;
  if (!keys[role]) throw new Error(`no dev key for role ${role}`);
  return privateKeyToAccount(keys[role]);
}

export async function GET(req: Request) {
  if (!allowed(req)) return new NextResponse('Not found', { status: 404 });
  const url = new URL(req.url);
  if (url.searchParams.has('script')) {
    return new NextResponse(SHIM, { headers: { 'content-type': 'text/javascript' } });
  }
  const role = url.searchParams.get('role') ?? 'merchant';
  return NextResponse.json({ address: wallet(role).address });
}

export async function POST(req: Request) {
  if (!allowed(req)) return new NextResponse('Not found', { status: 404 });
  const { role, method, params } = await req.json();
  const account = wallet(role);
  const client = createWalletClient({ account, chain, transport: rpcTransport() });
  try {
    if (method === 'eth_sendTransaction') {
      const t = params[0];
      const hash = await client.sendTransaction({
        to: t.to,
        data: t.data,
        value: t.value ? BigInt(t.value) : undefined,
        gas: t.gas ? BigInt(t.gas) : undefined,
      });
      return NextResponse.json({ result: hash });
    }
    if (method === 'eth_signTypedData_v4') {
      const typed = typeof params[1] === 'string' ? JSON.parse(params[1]) : params[1];
      const { EIP712Domain: _ignored, ...types } = typed.types;
      const sig = await account.signTypedData({ domain: typed.domain, types, primaryType: typed.primaryType, message: typed.message });
      return NextResponse.json({ result: sig });
    }
    if (method === 'personal_sign') {
      const sig = await account.signMessage({ message: { raw: params[0] as Hex } });
      return NextResponse.json({ result: sig });
    }
    return NextResponse.json({ error: { code: 4200, message: `unsupported ${method}` } });
  } catch (e) {
    return NextResponse.json({ error: { code: -32000, message: (e as Error).message.split('\n')[0] } });
  }
}

// EIP-1193 provider shim installed as window.ethereum in local development only.
const SHIM = `(() => {
  const role = () => localStorage.getItem('accrue-dev-role') || 'merchant';
  const listeners = {};
  let account;
  async function rpc(method, params) {
    const r = await fetch('${RPC_URL}', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
    const j = await r.json();
    if (j.error) throw Object.assign(new Error(j.error.message), { code: j.error.code, data: j.error.data });
    return j.result;
  }
  async function signer(method, params) {
    const r = await fetch('/api/dev-wallet', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role: role(), method, params }) });
    const j = await r.json();
    if (j.error) throw Object.assign(new Error(j.error.message), { code: j.error.code });
    return j.result;
  }
  const provider = {
    isAccrueDevWallet: true,
    async request({ method, params = [] }) {
      switch (method) {
        case 'eth_requestAccounts':
        case 'eth_accounts':
          if (!account) account = (await (await fetch('/api/dev-wallet?role=' + role())).json()).address;
          return [account];
        case 'eth_chainId': return '0x61';
        case 'net_version': return '97';
        case 'wallet_switchEthereumChain':
        case 'wallet_addEthereumChain':
        case 'wallet_requestPermissions':
        case 'wallet_revokePermissions': return null;
        case 'wallet_getPermissions': return [{ parentCapability: 'eth_accounts' }];
        case 'eth_sendTransaction':
        case 'eth_signTypedData_v4':
        case 'personal_sign': return signer(method, params);
        default: return rpc(method, params);
      }
    },
    on(ev, fn) { (listeners[ev] ||= []).push(fn); return provider; },
    removeListener(ev, fn) { listeners[ev] = (listeners[ev] || []).filter((f) => f !== fn); return provider; },
  };
  window.ethereum = provider;
  console.info('[accrue] development test wallet active, role =', role());
})();`;

import { ZamaSDK, memoryStorage } from '@zama-fhe/sdk';
import { bscTestnet as fheBscTestnet } from '@zama-fhe/sdk/chains';
import { node } from '@zama-fhe/sdk/node';
import { createConfig } from '@zama-fhe/sdk/viem';
import { NextResponse } from 'next/server';
import {
  concat,
  createPublicClient,
  createWalletClient,
  isAddress,
  keccak256,
  parseEther,
  toHex,
  type Address,
  type Hex,
  type PrivateKeyAccount,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

import { LEGACY, ACCRUE, RPC_URL, TOKEN, rpcTransport, UNDERLYING, chain as bscTestnet, erc20Abi, tokenAbi } from '@/lib/config';
import { reserve } from '@/lib/simulation';
import { accrueAbi } from '@/lib/generated';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Simulated customers: three server wallets that pay a merchant fixed encrypted test amounts. Testnet only.
// Customer 0 is SIMULATOR_PRIVATE_KEY (a server env var, never sent to the browser); customers 1 and 2 are derived
// from it, so one secret covers all three. They take turns by the merchant's payment count, so a new merchant
// reaches the "distinct customers" threshold of an offer instead of being paid by the same wallet every time.
const CUSTOMERS = 3;
const GAS_FLOOR = parseEther('0.002');
const GAS_TOP_UP = parseEther('0.004');
const TOP_UP = 1_000_000_000n; // $1,000 of test USDC when a customer runs low

const publicClient = createPublicClient({ chain: bscTestnet, transport: rpcTransport() });

type Customer = { account: PrivateKeyAccount; sdk: ZamaSDK; balance?: bigint; operator?: boolean };
let pool: Customer[] | undefined; // reused while the server instance stays warm: no WASM reload, no repeat decrypts

function customers(key: Hex): Customer[] {
  if (pool) return pool;
  pool = Array.from({ length: CUSTOMERS }, (_, i) => {
    const account = privateKeyToAccount(i === 0 ? key : keccak256(concat([key, toHex(`accrue-customer-${i}`)])));
    const walletClient = createWalletClient({ account, chain: bscTestnet, transport: rpcTransport() });
    const sdk = new ZamaSDK(
      createConfig({
        chains: [{ ...fheBscTestnet, network: RPC_URL }],
        publicClient,
        walletClient,
        storage: memoryStorage,
        relayers: { [fheBscTestnet.id]: node() },
      }),
    );
    return { account, sdk };
  });
  return pool;
}


/** Wait for a transaction, but never longer than 40 s, so the request ends inside the 60 s function limit. */
async function mined(hash: Hex) {
  try {
    return await publicClient.waitForTransactionReceipt({ hash, timeout: 40_000 });
  } catch {
    throw new Error(`BSC testnet has not mined ${hash.slice(0, 10)}… yet. Try again in a minute.`);
  }
}

async function write(account: PrivateKeyAccount, address: Address, abi: readonly unknown[], functionName: string, args: readonly unknown[]) {
  const walletClient = createWalletClient({ account, chain: bscTestnet, transport: rpcTransport() });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hash = await walletClient.writeContract({ address, abi: abi as any, functionName, args } as any);
  const r = await mined(hash);
  if (r.status !== 'success') throw new Error(`${functionName} reverted`);
  return hash;
}

let busy = false;
export async function POST(req: Request) {
  if (busy) return NextResponse.json({error:'Simulator is busy. Try again shortly.'},{status:429});
  busy = true;
  try { return await simulate(req); } finally { busy = false; }
}

async function simulate(req: Request) {
  if (LEGACY) return NextResponse.json({ error: 'The archived deployment is read-only.' }, { status: 409 });
  const body = await req.json().catch(() => ({}));
  const merchant = body?.merchant as string;
  if (typeof merchant !== 'string' || !isAddress(merchant) || !Number.isSafeInteger(body.paymentCount) || body.paymentCount < 0)
    return NextResponse.json({ error: 'Provide a merchant address and current payment count.' }, { status: 400 });
  const key = process.env.SIMULATOR_PRIVATE_KEY as Hex | undefined;
  if (!key) return NextResponse.json({ error: 'The customer simulator is not configured on this deployment.' }, { status: 503 });

  const version = await publicClient.readContract({address:ACCRUE,abi:accrueAbi,functionName:'VERSION'}).catch(()=>0n);
  if (version !== 2n) return NextResponse.json({error:'Simulator requires v2.'},{status:409});
  const all = customers(key);
  if (all.some((c) => c.account.address.toLowerCase() === merchant.toLowerCase()))
    return NextResponse.json({ error: 'A simulated customer cannot pay itself.' }, { status: 400 });
  const started = Date.now();

  let unlock: (()=>Promise<void>)|null=null;
  try {
    const info = await publicClient.readContract({ address: ACCRUE, abi: accrueAbi, functionName: 'merchantInfo', args: [merchant as Address] });
    if (!info[0]) return NextResponse.json({ error: 'That address is not a registered merchant.' }, { status: 400 });
    if (!Number.isSafeInteger(body.paymentCount) || body.paymentCount !== Number(info[3]))
      return NextResponse.json({error:'Payment history changed. Refresh before sending another test payment.'},{status:409});
    unlock=await reserve(ACCRUE,merchant,String(info[3]));
    if(!unlock)return NextResponse.json({error:'Simulator is busy, a receipt is pending, or the test budget is exhausted. Check the payment history before retrying.'},{status:429});
    const turn = Number(info[3]) % CUSTOMERS; // paymentCount decides whose turn it is
    const c = all[turn];
    const funder = all[0].account;

    // Gas: customer 0 tops up the others with a little test BNB.
    if (turn !== 0) {
      const gas = await publicClient.getBalance({ address: c.account.address });
      if (gas < GAS_FLOOR) {
        const w = createWalletClient({ account: funder, chain: bscTestnet, transport: rpcTransport() });
        const receipt = await mined(await w.sendTransaction({ to: c.account.address, value: GAS_TOP_UP }));
        if (receipt.status !== 'success') throw new Error('Test gas top-up reverted');
      }
    }

    const amount = [12000000n, 18000000n, 30000000n][turn];

    // Reconcile this simulator wallet before every attempt.
    if (c.balance === undefined) {
      const h = (await publicClient.readContract({ address: TOKEN, abi: tokenAbi, functionName: 'confidentialBalanceOf', args: [c.account.address] })) as Hex;
      c.balance = 0n;
      if (h !== `0x${'0'.repeat(64)}`) {
        const out = (await c.sdk.decryption.decryptValues([{ encryptedValue: h, contractAddress: TOKEN }])) as Record<string, bigint>;
        c.balance = BigInt(out[h] ?? out[h.toLowerCase() as Hex] ?? 0n);
      }
    }
    {
      c.operator = await publicClient.readContract({ address: TOKEN, abi: tokenAbi, functionName: 'isOperator', args: [c.account.address, ACCRUE] });
      if (!c.operator) {
        await write(c.account, TOKEN, tokenAbi, 'setOperator', [ACCRUE, Math.floor(Date.now() / 1000) + 3600]);
        c.operator = true;
      }
    }
    const jobs: Promise<unknown>[] = [];
    if (c.balance < amount) {
      jobs.push(
        (async () => {
          await write(c.account, UNDERLYING, erc20Abi, 'mint', [c.account.address, TOP_UP]);
          const { txHash } = await c.sdk.createWrappedToken(TOKEN).shield(TOP_UP);
          if ((await mined(txHash)).status !== 'success') throw new Error('Shield reverted');
          c.balance! += TOP_UP;
        })(),
      );
    }
    // Encrypt while any top-up is mining.
    const encrypted = c.sdk.encrypt({ values: [{ value: amount, type: 'euint64' }], contractAddress: ACCRUE, userAddress: c.account.address });
    const [{ encryptedValues, inputProof }] = await Promise.all([encrypted, ...jobs]);
    const handle = typeof encryptedValues[0] === 'string' ? encryptedValues[0] : toHex(encryptedValues[0] as unknown as Uint8Array);
    const proof = typeof inputProof === 'string' ? inputProof : toHex(inputProof as unknown as Uint8Array);
    // A checkout can land while the simulator is funding or encrypting.
    const latest = await publicClient.readContract({ address: ACCRUE, abi: accrueAbi, functionName: 'merchantInfo', args: [merchant] });
    if (latest[3] !== info[3]) {
      c.balance = undefined;
      return NextResponse.json({ error: 'Payment history changed. Refresh before sending another test payment.' }, { status: 409 });
    }
    const hash = await write(c.account, ACCRUE, accrueAbi, 'pay', [merchant, handle, proof]);
    c.balance = undefined; // re-read actual balance, including zero movement
    // The amount is deliberately not returned: the merchant unseals it like any other payment.
    return NextResponse.json({ ok: true, hash, payer: c.account.address, customer: turn + 1, simulated: true, ms: Date.now() - started });
  } catch {
    for (const c of all) c.balance = undefined; // re-read balances next time
    return NextResponse.json({ error: 'Simulation interrupted. Check receipts before retrying. Pending requests are reserved for five minutes.' }, { status: 503 });
  } finally {
    if(unlock)await unlock().catch(()=>undefined);
  }
}

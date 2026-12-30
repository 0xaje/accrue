// End-to-end run of Accrue on BNB Smart Chain testnet through Zama's real relayer and KMS.
// Every value is really encrypted; nothing here is mocked. Each role signs with its own test wallet,
// read from ../../wallets/testnet-wallets.json (git-ignored). Keys are never printed or written.
// Results (tx hashes and decrypted values seen by each role) go to ../../deployments/bsc-testnet-e2e.json.
//
// Set ACCRUE_EXPECTED_ADDRESS to the fresh deployment before running node scripts/testnet-e2e.mjs.
import { readFileSync, writeFileSync } from 'node:fs';

import { ZamaSDK, memoryStorage } from '@zama-fhe/sdk';
import { bscTestnet as fheBscTestnet } from '@zama-fhe/sdk/chains';
import { node } from '@zama-fhe/sdk/node';
import { createConfig } from '@zama-fhe/sdk/viem';
import { concat, createPublicClient, createWalletClient, http, keccak256, parseAbi, toHex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { bscTestnet as baseChain } from 'viem/chains';

// BSC testnet pays 0.1 gwei; public RPCs sometimes quote 0, and a zero-fee transaction is never mined.
const MIN_PRIORITY_FEE = 100_000_000n;
const bscTestnet = {
  ...baseChain,
  fees: {
    async defaultPriorityFee({ client }) {
      try {
        const q = BigInt(await client.request({ method: 'eth_maxPriorityFeePerGas' }));
        return q > MIN_PRIORITY_FEE ? q : MIN_PRIORITY_FEE;
      } catch {
        return MIN_PRIORITY_FEE;
      }
    },
  },
};

const RPC = process.env.BSC_TESTNET_RPC_URL ?? 'https://bsc-testnet-rpc.publicnode.com';
const root = (p) => new URL(`../../${p}`, import.meta.url);
const deployment = JSON.parse(readFileSync(root('deployments/bsc-testnet.json'), 'utf8'));
const wallets = JSON.parse(readFileSync(process.env.ACCRUE_WALLETS_FILE || root('wallets/testnet-wallets.json'), 'utf8')).wallets;
const ACCRUE = deployment.accrue;
const TOKEN = deployment.token;
const UNDERLYING = deployment.underlying;
const accrueAbi = JSON.parse(readFileSync(new URL('../artifacts/contracts/Accrue.sol/Accrue.json', import.meta.url))).abi;
const erc20Abi = parseAbi([
  'function mint(address to, uint256 amount)',
  'function balanceOf(address) view returns (uint256)',
]);
const tokenAbi = parseAbi([
  'function setOperator(address operator, uint48 until)',
  'function isOperator(address holder, address spender) view returns (bool)',
  'function confidentialBalanceOf(address) view returns (bytes32)',
]);

const USD = (n) => BigInt(Math.round(n * 1e6));
const fmt = (v) => `$${(Number(v) / 1e6).toFixed(2)}`;
const publicClient = createPublicClient({ chain: bscTestnet, transport: http(RPC) });
const fheChain = { ...fheBscTestnet, network: RPC };

const log = {
  network: 'bscTestnet',
  chainId: 97,
  accrue: ACCRUE,
  token: TOKEN,
  deployer: deployment.deployer,
  deploymentTx: deployment.deploymentTx,
  startedAt: new Date().toISOString(),
  steps: [],
};
const save = () => writeFileSync(root('deployments/bsc-testnet-e2e.json'), JSON.stringify(log, null, 2) + '\n');
function record(step, extra = {}) {
  log.steps.push({ step, ...extra });
  save();
  console.log(`✔ ${step}`, extra.tx ? `https://testnet.bscscan.com/tx/${extra.tx}` : '', extra.value ?? '');
}

function role(name, label = name) {
  const w = wallets.find((x) => x.role === name);
  if (!w) throw new Error(`no wallet with role ${name}`);
  return participant(label, w.privateKey);
}
// The simulator's second customer wallet: derived exactly as web/app/api/simulate does.
function simulatedCustomer(i, label) {
  const sim = wallets.find((x) => x.role === 'simulator');
  return participant(label, keccak256(concat([sim.privateKey, toHex(`accrue-customer-${i}`)])));
}
function participant(name, privateKey) {
  const account = privateKeyToAccount(privateKey);
  const walletClient = createWalletClient({ account, chain: bscTestnet, transport: http(RPC) });
  const sdk = new ZamaSDK(
    createConfig({ chains: [fheChain], publicClient, walletClient, storage: memoryStorage, relayers: { [fheChain.id]: node() } }),
  );
  return { name, address: account.address, walletClient, sdk };
}

async function send(who, address, abi, functionName, args) {
  const hash = await who.walletClient.writeContract({ address, abi, functionName, args, chain: bscTestnet, account: who.walletClient.account });
  const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 180_000 });
  if (receipt.status !== 'success') throw new Error(`${functionName} reverted: ${hash}`);
  return { hash, receipt };
}
const read = (functionName, args = []) => publicClient.readContract({ address: ACCRUE, abi: accrueAbi, functionName, args });

async function encrypt(who, value) {
  const { encryptedValues, inputProof } = await who.sdk.encrypt({
    values: [{ value, type: 'euint64' }],
    contractAddress: ACCRUE,
    userAddress: who.address,
  });
  const h = encryptedValues[0];
  return { handle: typeof h === 'string' ? h : toHex(h), proof: typeof inputProof === 'string' ? inputProof : toHex(inputProof) };
}
async function decrypt(who, handle, contractAddress = ACCRUE) {
  const out = await who.sdk.decryption.decryptValues([{ encryptedValue: handle, contractAddress }]);
  return out[handle];
}
async function publicReveal(who, handle) {
  // The KMS result can lag the receipt; retry for a while.
  for (let i = 0; i < 30; i++) {
    try {
      const r = await who.sdk.decryption.decryptPublicValues([handle]);
      return { value: r.clearValues[handle], proof: r.decryptionProof };
    } catch (e) {
      if (i === 29) throw e;
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
}
async function withRetry(label, fn) {
  for (let i = 0; i < 20; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i === 19) throw e;
      console.log(`  … ${label} not ready (${String(e.message).slice(0, 80)}), retrying`);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

async function authorise(who) {
  if (await publicClient.readContract({ address: TOKEN, abi: tokenAbi, functionName: 'isOperator', args: [who.address, ACCRUE] })) return;
  const until = Math.floor(Date.now() / 1000) + 3600;
  const o = await send(who, TOKEN, tokenAbi, 'setOperator', [ACCRUE, until]);
  record(`${who.name}: authorise Accrue as cUSDCMock operator`, { tx: o.hash });
}

async function fundConfidential(who, dollars) {
  const amount = USD(dollars);
  const m = await send(who, UNDERLYING, erc20Abi, 'mint', [who.address, amount]);
  record(`${who.name}: mint ${fmt(amount)} USDCMock (public test faucet)`, { tx: m.hash });
  const token = who.sdk.createWrappedToken(TOKEN);
  const { txHash } = await token.shield(amount);
  if ((await publicClient.waitForTransactionReceipt({ hash: txHash, timeout: 180_000 })).status !== 'success') throw new Error('Shield reverted');
  record(`${who.name}: shield ${fmt(amount)} into cUSDCMock (amount now hidden)`, { tx: txHash });
  await authorise(who);
}

const merchant = role('merchant');
const lender = role('lender');
const customerA = role('simulator', 'customer A');
const customerB = simulatedCustomer(1, 'customer B');
const auditor = role('auditor');
const stranger = role('stranger');
if (deployment.accrue.toLowerCase() !== process.env.ACCRUE_EXPECTED_ADDRESS?.toLowerCase()) throw new Error('Set ACCRUE_EXPECTED_ADDRESS to the new testnet contract');
if (await publicClient.getChainId() !== 97 || deployment.version !== 2 || deployment.chainId !== 97 || await read('VERSION') !== 2n) throw new Error('Requires Accrue v2 on BSC testnet');

if ((await read('merchantInfo', [merchant.address]))[0]) throw new Error('Merchant already registered. Inspect prior evidence before starting a new run.');
console.log('Accrue', ACCRUE, 'on BSC testnet');

// Confidential balances at the start, so every change below is measured from this run alone.
const ZERO = '0x' + '0'.repeat(64);
async function balanceOf(who) {
  const handle = await publicClient.readContract({ address: TOKEN, abi: tokenAbi, functionName: 'confidentialBalanceOf', args: [who.address] });
  if (handle === ZERO) return 0n;
  return BigInt(await withRetry(`${who.name} balance decrypt`, () => decrypt(who, handle, TOKEN)));
}
const people = { merchant, lender, customerA, customerB };
const opening = {};
for (const [k, who] of Object.entries(people)) {
  opening[k] = await balanceOf(who);
  record(k + ': opening balance checked privately');
}

// 1. Merchant onboarding
if (!(await read('merchantInfo', [merchant.address]))[0]) {
  const r = await send(merchant, ACCRUE, accrueAbi, 'registerMerchant', ["Ada's Bakery"]);
  record("merchant: register \"Ada's Bakery\"", { tx: r.hash });
}
await authorise(merchant); // needed later for early repayment

// 2. Everyone gets confidential test dollars
await fundConfidential(customerA, 2_000);
await fundConfidential(customerB, 2_000);
await fundConfidential(lender, 1_000);

// 3. Lender posts and funds an offer
const r3 = await send(lender, ACCRUE, accrueAbi, 'createOffer', [
  'Working capital — BNB testnet', 10_000, 2_000, 800, 2, 90, USD(250), USD(1_000),
]);
const offerId = (await read('offersOf',[lender.address])).at(-1);
record(`lender: create offer #${offerId} (1x revenue, 20% of sales, 8% fee, ≥2 payers, ≥$250/30d)`, { tx: r3.hash });
let e = await encrypt(lender, USD(1_000));
let r = await send(lender, ACCRUE, accrueAbi, 'fundOffer', [offerId, e.handle, e.proof]);
record('lender: fund offer with encrypted $1,000', { tx: r.hash });

// 4. Customers pay the merchant in encrypted amounts
e = await encrypt(customerA, USD(300));
r = await send(customerA, ACCRUE, accrueAbi, 'pay', [merchant.address, e.handle, e.proof]);
record('customer A: pay encrypted $300', { tx: r.hash });
e = await encrypt(customerB, USD(200));
r = await send(customerB, ACCRUE, accrueAbi, 'pay', [merchant.address, e.handle, e.proof]);
record('customer B: pay encrypted $200', { tx: r.hash });

// 4b. The contract keeps its own payment records (history does not depend on RPC log retention)
for (const [n, who, dollars, first] of [[1n, customerA, 300, true], [2n, customerB, 200, true]]) {
  const p = await read('payment', [merchant.address, n]);
  if (p.payer.toLowerCase() !== who.address.toLowerCase() || p.firstTime !== first) throw new Error(`payment record #${n} does not match`);
  const amount = BigInt(await withRetry('payment decrypt', () => decrypt(merchant, p.amount)));
  if (amount !== USD(dollars)) throw new Error(`payment record #${n} amount ${amount} != ${USD(dollars)}`);
  record(`payment record #${n} read from the contract: payer ${who.name}, block ${p.blockNumber}, merchant unseals ${fmt(amount)}`);
}

// 5. Who can read the revenue?
let [rolling] = await read('revenueHandles', [merchant.address]);
const merchantSees = await withRetry('merchant decrypt', () => decrypt(merchant, rolling));
record('merchant decrypts own 30-day revenue', { value: fmt(merchantSees) });
try {
  await decrypt(stranger, rolling);
  record('ATTACK FAILED TO BE BLOCKED: stranger decrypted revenue', { value: 'unexpected' });
  throw new Error('stranger could decrypt');
} catch (err) {
  if (!/not entitled|NotEntitledError/i.test(String(err.message))) throw err;
  record('attack: stranger tries to decrypt revenue → refused by Zama ACL', { value: String(err.message).slice(0, 140) });
}
try {
  await decrypt(lender, rolling);
  throw new Error('lender could decrypt');
} catch (err) {
  if (!/not entitled|NotEntitledError/i.test(String(err.message))) throw err;
  record('lender tries to decrypt revenue → refused (lender never sees revenue)', { value: String(err.message).slice(0, 140) });
}
r = await send(merchant, ACCRUE, accrueAbi, 'grantAuditor', [auditor.address]);
record('merchant: grant auditor read access', { tx: r.hash });
[rolling] = await read('auditorSnapshot', [merchant.address, auditor.address]);
record('auditor decrypts revenue with merchant consent', { value: fmt(await withRetry('auditor decrypt', () => decrypt(auditor, rolling))) });

// 5b. Selective disclosure: prove revenue thresholds to a landlord without revealing the figure
for (const [dollars, purpose] of [[400, 'Shop lease application'], [5_000, 'Supplier credit line']]) {
  r = await send(merchant, ACCRUE, accrueAbi, 'proveRevenueAtLeast', [USD(dollars), stranger.address, purpose]);
  const pid = (await read('proofsOf',[merchant.address])).at(-1);
  record(`merchant: prove "30-day revenue ≥ ${fmt(USD(dollars))}" for ${purpose} (proof #${pid})`, { tx: r.hash });
  const pinfo = await read('proofInfo', [pid]);
  const pr = await publicReveal(merchant, pinfo[7]);
  r = await send(merchant, ACCRUE, accrueAbi, 'revealProof', [pid, pr.value, pr.proof]);
  record(`proof #${pid} answer verified on-chain (figure stays sealed)`, { tx: r.hash, value: `revenue ≥ ${fmt(USD(dollars))} = ${pr.value}` });
}

// 6. Over-limit attempt: $900 against $500 revenue → encrypted zero, public "no"
e = await encrypt(merchant, USD(900));
r = await send(merchant, ACCRUE, accrueAbi, 'requestAdvance', [offerId, e.handle, e.proof]);
let loanId = (await read('loansOf',[merchant.address])).at(-1);
record(`attack: merchant requests $900 against $500 revenue (loan #${loanId})`, { tx: r.hash });
let h = await read('loanHandles', [loanId]);
let rev = await publicReveal(merchant, h[4]);
r = await send(merchant, ACCRUE, accrueAbi, 'revealDecision', [loanId, rev.value, rev.proof]);
record(`public decision bit for loan #${loanId}, verified on-chain with KMS signatures`, { tx: r.hash, value: `approved = ${rev.value}` });
if (rev.value || BigInt(await decrypt(merchant,h[1])) !== 0n) throw new Error('Expected a zero draw');
record('principal disbursed on rejected loan (merchant view)', {
  value: fmt(await withRetry('principal decrypt', async () => decrypt(merchant, (await read('loanHandles', [loanId]))[1]))),
});

// 7. Honest request after the cooldown
const cooldown = deployment.applicationCooldown;
console.log(`  waiting ${cooldown}s application cooldown…`);
await new Promise((res) => setTimeout(res, (cooldown + 15) * 1000));
e = await encrypt(merchant, USD(400));
r = await send(merchant, ACCRUE, accrueAbi, 'requestAdvance', [offerId, e.handle, e.proof]);
loanId = (await read('loansOf',[merchant.address])).at(-1);
record(`merchant requests encrypted $400 advance (loan #${loanId})`, { tx: r.hash });
h = await read('loanHandles', [loanId]);
rev = await publicReveal(merchant, h[4]);
r = await send(merchant, ACCRUE, accrueAbi, 'revealDecision', [loanId, rev.value, rev.proof]);
record(`public decision bit for loan #${loanId}`, { tx: r.hash, value: `approved = ${rev.value}` });
h = await read('loanHandles', [loanId]);
if (!rev.value || BigInt(await decrypt(merchant,h[1])) !== USD(400)) throw new Error('Expected a $400 draw');
record('lender decrypts funded principal', { value: fmt(await withRetry('principal decrypt', () => decrypt(lender, h[1]))) });
async function verifyPrivateDebt(handle) {
  try { await decrypt(lender, handle); }
  catch (err) {
    if (!/not entitled|NotEntitledError/i.test(String(err.message))) throw err;
    record('Lender denied access to changing debt');
    return;
  }
  throw new Error('Lender could decrypt changing debt');
}
await verifyPrivateDebt(h[2]);

// 8. A sale arrives and repays automatically under encryption
e = await encrypt(customerA, USD(1_000));
r = await send(customerA, ACCRUE, accrueAbi, 'pay', [merchant.address, e.handle, e.proof]);
record('customer A: pay encrypted $1,000 → 20% auto-routed to repayment escrow', { tx: r.hash });
h = await read('loanHandles', [loanId]);
await verifyPrivateDebt(h[2]);
record('merchant decrypts remaining owed', { value: fmt(await withRetry('owed decrypt', () => decrypt(merchant, h[2]))) });
record('merchant decrypts repayment escrow', { value: fmt(await withRetry('escrow decrypt', () => decrypt(merchant, h[3]))) });
try {
  await decrypt(lender, h[3]);
  throw new Error('lender could decrypt escrow');
} catch (err) {
  if (!/not entitled|NotEntitledError/i.test(String(err.message))) throw err;
  record('lender tries to read per-sale repayments → refused', { value: String(err.message).slice(0, 140) });
}

// 9. Lender checks progress with one public bit
r = await send(lender, ACCRUE, accrueAbi, 'requestMilestone', [loanId, 2_500]);
record('lender asks: is ≥25% repaid?', { tx: r.hash });
h = await read('loanHandles', [loanId]);
rev = await publicReveal(lender, h[6]);
r = await send(lender, ACCRUE, accrueAbi, 'revealMilestone', [loanId, rev.value, rev.proof]);
record('milestone bit verified on-chain', { tx: r.hash, value: `≥25% repaid = ${rev.value}` });

await finish(loanId);

async function finish(loanId) {
  let e, r, h, rev;
  // The last $1,160 sale repays $232, with $928 left for the merchant.
  e = await encrypt(customerB, USD(1160));
  r = await send(customerB, ACCRUE, accrueAbi, 'pay', [merchant.address, e.handle, e.proof]);
  record('customer B: final $1,160 sale clears remaining $232', { tx: r.hash });
  r = await send(merchant, ACCRUE, accrueAbi, 'requestSettlement', [loanId]);
  record('request settlement check (owed == 0, encrypted)', { tx: r.hash });
  h = await read('loanHandles', [loanId]);
  rev = await publicReveal(merchant, h[5]);
  r = await send(merchant, ACCRUE, accrueAbi, 'finalizeSettlement', [loanId, rev.value, rev.proof]);
  if (!rev.value) throw new Error('Sales failed to clear the balance');
  record('settlement bit verified on-chain', { tx: r.hash, value: `repaid = ${rev.value}` });
  r = await send(lender, ACCRUE, accrueAbi, 'claimRepayments', [loanId]);
  record('lender claims repayment escrow', { tx: r.hash });
  const info = await read('loanInfo', [loanId]);
  record('final loan status (public)', { value: ['None', 'Pending', 'Active', 'Rejected', 'Repaid', 'Defaulted'][info[2]] });

  // 11. Every wallet's balance change in this run, checked against the expected figure.
  const expected = { lender: USD(432), merchant: USD(300 + 200 + 400 + 800 + 928), customerA: USD(2000 - 300 - 1000), customerB: USD(2000 - 200 - 1160) };
  for (const [k, who] of Object.entries(people)) {
    const closing = await balanceOf(who);
    const change = closing - opening[k];
    if (change !== expected[k]) throw new Error(`${who.name}: balance changed by ${fmt(change)}, expected ${fmt(expected[k])}`);
    record(`${who.name}: balance change in this run ${change >= 0n ? '+' : '−'}${fmt(change >= 0n ? change : -change)}, as expected`);
  }
  const payments = await read('paymentsOf', [merchant.address, 1n, 10n]);
  record(`contract holds ${payments.length} payment records for the merchant and ${await read('activityCount')} activity blocks`);
  // Seed an independent, small demo offer after the accounting assertions.
  const starter = await send(lender, ACCRUE, accrueAbi, 'createOffer', [
    'Starter capital', 10000, 2000, 500, 2, 90, USD(10), USD(100),
  ]);
  record('Create Starter capital for hands-on demos', {tx:starter.hash});
  const ids = await read('offersOf',[lender.address]);
  const funding = await encrypt(lender, USD(300));
  const funded = await send(lender, ACCRUE, accrueAbi, 'fundOffer', [ids.at(-1),funding.handle,funding.proof]);
  record('Fund Starter capital from recovered test tokens', {tx:funded.hash});
  log.finishedAt = new Date().toISOString();
  save();
  console.log('\nDone. Evidence written to deployments/bsc-testnet-e2e.json');
  process.exit(0);
}

import assert from 'node:assert/strict';
import { before, beforeEach, describe, it } from 'node:test';

import { network } from 'hardhat';
import { type Address, type Hex, getAddress } from 'viem';

const { viem, fhevm, networkHelpers } = await network.create();

const DAY = 86_400n;
const USD = (n: number) => BigInt(Math.round(n * 1_000_000)); // 6 decimals, like cUSDCMock
const FAR = Number(2n ** 47n);

void describe('processor-confirmed pilot', () => {
  let wallets: Awaited<ReturnType<typeof viem.getWalletClients>>;
  let merchant: Address, lender: Address, auditor: Address, stranger: Address;
  let customers: Address[];
  let token: Awaited<ReturnType<typeof viem.deployContract<'TestConfidentialUSD'>>>;
  const acct = (a: Address) => ({ account: a });

  async function enc(contract: Address, user: Address, value: bigint) {
    const r = await fhevm.helpers.encryptUint64({ value, contractAddress: contract, userAddress: user });
    return { handle: r.externalEuint64, proof: r.inputProof };
  }
  const dec = (handle: Hex, contract: Address, user: Address) =>
    fhevm.helpers.decryptUint64({ euint64: handle, contractAddress: contract, userAddress: user });
  const balance = async (who: Address) => dec(await token.read.confidentialBalanceOf([who]), token.address, who);

  before(async () => {
    // Cold startup can leave the simulated block behind the SDK wall-clock permit.
    await networkHelpers.time.increase(3600);
    wallets = await viem.getWalletClients();
    [merchant, lender, auditor, stranger] = wallets.slice(0, 4).map((w) => getAddress(w.account.address));
    customers = wallets.slice(4, 9).map((w) => getAddress(w.account.address));
  });

  let pilot: Awaited<ReturnType<typeof viem.deployContract<'VerifiedAccrue'>>>;
  let ledger: Awaited<ReturnType<typeof viem.getContractAt<'VerifiedLedger'>>>;
  const key = (n: number): Hex => `0x${n.toString(16).padStart(64, '0')}`;

  beforeEach(async () => {
    token = await viem.deployContract('TestConfidentialUSD');
    for (const who of [lender, merchant, ...customers]) await token.write.mint([who, USD(50_000)]);
    pilot = await viem.deployContract('VerifiedAccrue', [token.address, auditor, stranger]);
    ledger = await viem.getContractAt('VerifiedLedger', await pilot.read.ledger());
    for (const a of [lender, ...customers]) await token.write.setOperator([pilot.address, FAR], acct(a));
    await pilot.write.registerMerchant(['Pilot'], acct(merchant));
    await pilot.write.createOffer(['Verified', 10000, 2000, 800, 2, 90, USD(250), USD(1000)], acct(lender));
    const e = await enc(pilot.address, lender, USD(2000));
    await pilot.write.fundOffer([1n, e.handle, e.proof], acct(lender));
  });
  async function sale(payer: Address, dollars: number) {
    const e = await enc(pilot.address, payer, USD(dollars));
    await pilot.write.pay([merchant, e.handle, e.proof], acct(payer));
  }
  async function confirm(num: number, payer: Address, dollars: number, ref = num, who = auditor, expiry = BigInt(FAR)) {
    const e = await enc(ledger.address, who, USD(dollars));
    return ledger.write.confirm([key(ref), merchant, payer, BigInt(num), expiry, e.handle, e.proof], acct(who));
  }
  async function adjust(num: number, ref: number, dollars: number) {
    const e = await enc(ledger.address, auditor, USD(dollars));
    return ledger.write.adjust([key(num), key(ref), e.handle, e.proof], acct(auditor));
  }
  async function draw(dollars: number) {
    await networkHelpers.time.increase(601);
    await ledger.write.prepare([lender], acct(merchant));
    const e = await enc(pilot.address, merchant, USD(dollars));
    await pilot.write.requestAdvance([1n, e.handle, e.proof], acct(merchant));
    const id = await pilot.read.loanCount();
    const h = await pilot.read.loanHandles([id]);
    const v = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: h[4] });
    await pilot.write.revealDecision([id, v.clearValue, v.checkSignaturesArgs.decryptionProof]);
    return v.clearValue;
  }
  async function pair() {
    await sale(customers[0], 300);
    await confirm(1, customers[0], 300);
    await networkHelpers.time.increase(Number(DAY));
    await sale(customers[1], 200);
    await confirm(2, customers[1], 200);
  }
  void it('requires a finalized receipt, correct payer, fresh authority and unique references', async () => {
    await sale(customers[0], 300);
    await assert.rejects(confirm(1, customers[0], 300, 1, merchant), /Unauthorized/);
    await assert.rejects(confirm(1, customers[0], 300, 1, auditor, 1n), /InvalidRecord/);
    await assert.rejects(confirm(1, customers[1], 300), /InvalidRecord/);
    await assert.rejects(confirm(2, customers[0], 300), /UnknownPayment/);
    await confirm(1, customers[0], 300);
    await assert.rejects(confirm(1, customers[0], 300, 2), /InvalidRecord/);
    await sale(customers[1], 200);
    await assert.rejects(confirm(2, customers[1], 200, 1), /InvalidRecord/);
    await ledger.write.configure([customers[4], true], acct(stranger));
    await assert.rejects(confirm(2, customers[1], 200), /Unauthorized/);
    await assert.rejects(draw(100), /Suspended/);
    await ledger.write.configure([customers[4], false], acct(stranger));
    await confirm(2, customers[1], 200, 2, customers[4]);
    await ledger.write.hold([merchant, true], acct(stranger));
    await assert.rejects(draw(100), /Suspended/);
  });
  void it('excludes open sales and mismatches, caps cumulative returns and protects net amounts', async () => {
    await pair();
    await sale(customers[2], 500);
    assert.equal(await draw(600), false);
    await confirm(3, customers[2], 600);
    assert.equal(await draw(600), false);
    await adjust(1, 40, 100);
    await assert.rejects(adjust(1, 40, 100), /InvalidRecord/);
    await adjust(1, 41, 500);
    const net = (await ledger.read.sales([key(1)]))[4];
    assert.equal(await dec(net, ledger.address, merchant), 0n);
    await assert.rejects(dec(net, ledger.address, lender));
    assert.equal(await draw(100), false);
  });
  void it('caps principal at projected repayments including fees, to one token unit', async () => {
    await pair();
    const before = await balance(merchant);
    assert.equal(await draw(400), false);
    assert.equal(await draw(277.777778), false);
    assert.equal(await balance(merchant), before);
    assert.equal(await draw(277.777777), true);
    assert.equal((await balance(merchant)) - before, USD(277.777777));
  });
  void it('uses net receipts after adjustments for affordability', async () => {
    await pair();
    await adjust(1, 4, 150);
    assert.equal(await draw(200), false);
    assert.equal(await draw(194.44), true);
  });
  void it('settles after a partial return, fixes the recipient and recovers a short delivery once', async () => {
    await pair();
    await adjust(1, 4, 150);
    assert.equal(await draw(400), false);
    await sale(customers[2], 250);
    await confirm(3, customers[2], 250);
    assert.equal(await draw(300), true);
    await adjust(2, 5, 40);
    await sale(customers[2], 1000);
    await sale(customers[3], 620);
    await pilot.write.requestSettlement([2n], acct(merchant));
    const h = await pilot.read.loanHandles([2n]);
    const v = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: h[5] });
    assert.equal(v.clearValue, true);
    await pilot.write.finalizeSettlement([2n, true, v.checkSignaturesArgs.decryptionProof]);
    const before = await balance(lender);
    await token.write.setShortDelivery([true]);
    await pilot.write.claimRepayments([2n], acct(stranger));
    assert.equal((await balance(lender)) - before, USD(162));
    const receipt = await pilot.read.claimReceipt([2n]);
    assert.equal(await dec(receipt, pilot.address, lender), USD(162));
    await assert.rejects(dec(receipt, pilot.address, stranger));
    await assert.rejects(pilot.write.claimRepayments([2n], acct(merchant)), /AlreadyClaimed/);
    await token.write.setShortDelivery([false]);
    await pilot.write.retryPayout(acct(lender));
    await pilot.write.retryPayout(acct(lender));
    assert.equal((await balance(lender)) - before, USD(324));
  });
  void it('expires by sale day, excludes lender activity and blocks stale certifications', async () => {
    await pair();
    await networkHelpers.time.increase(Number(29n * DAY));
    await sale(lender, 500);
    await confirm(3, lender, 500);
    assert.equal(await draw(100), false);
    await sale(customers[2], 500);
    await networkHelpers.time.increase(Number(30n * DAY));
    await assert.rejects(confirm(4, customers[2], 500), /InvalidRecord/);
  });
  void it('requires two days and rejects excessive concentration despite sufficient gross volume', async () => {
    await networkHelpers.time.increaseTo((BigInt(await networkHelpers.time.latest()) / DAY + 1n) * DAY + 60n);
    await sale(customers[0], 300);
    await sale(customers[1], 200);
    await confirm(1, customers[0], 300);
    await confirm(2, customers[1], 200);
    assert.equal(await draw(100), false);
    await networkHelpers.time.increase(Number(DAY));
    await sale(customers[0], 900);
    await confirm(3, customers[0], 900);
    assert.equal(await draw(100), false);
  });
  void it('invalidates an assessment on a return or UTC rollover', async () => {
    await pair();
    await ledger.write.prepare([lender], acct(merchant));
    await adjust(1, 20, 100);
    const e = await enc(pilot.address, merchant, USD(300));
    const stale = () => pilot.write.requestAdvance([1n, e.handle, e.proof], acct(merchant));
    await assert.rejects(stale, /StaleAssessment/);
    await ledger.write.prepare([lender], acct(merchant));
    await networkHelpers.time.increase(Number(DAY));
    await assert.rejects(stale, /StaleAssessment/);
  });
  void it('handles a full eight-receipt pilot window and recycles expired slots', async () => {
    await pair();
    for (let i = 3; i <= 8; i++) {
      await networkHelpers.time.increase(Number(DAY));
      const payer = customers[i % 4];
      await sale(payer, 50);
      await confirm(i, payer, 50);
    }
    await sale(customers[0], 55);
    await assert.rejects(confirm(9, customers[0], 55), /WindowFull/);
    assert.equal(await draw(300), true);
    await networkHelpers.time.increase(Number(30n * DAY));
    await sale(customers[1], 100);
    await confirm(10, customers[1], 100);
  });
  void it('blocks excessive refunds when two paid wallets remain', async () => {
    await pair();
    await adjust(1, 8, 201);
    assert.equal(await draw(250), false);
  });
  void it('counts only the true amount moved, even with a matching source claim', async () => {
    await sale(customers[0], 60000);
    await confirm(1, customers[0], 60000);
    assert.equal(await dec((await ledger.read.sales([key(1)]))[4], ledger.address, merchant), 0n);
  });
  void it('blocks new financing after proven default', async () => {
    await pair();
    assert.equal(await draw(250), true);
    await networkHelpers.time.increase(Number(91n * DAY));
    await pilot.write.requestSettlement([1n], acct(lender));
    const h = await pilot.read.loanHandles([1n]);
    const v = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: h[5] });
    await pilot.write.markDefault([1n, v.checkSignaturesArgs.decryptionProof], acct(lender));
    await assert.rejects(draw(100), /CreditHold/);
  });
});

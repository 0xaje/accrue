import assert from 'node:assert/strict';
import { before, beforeEach, describe, it } from 'node:test';

import { network } from 'hardhat';
import { type Address, type Hex, getAddress } from 'viem';

const { viem, fhevm, networkHelpers } = await network.create();

const DAY = 86_400n;
const WINDOW = 30;
const COOLDOWN = 3_600n;
const USD = (n: number) => BigInt(Math.round(n * 1_000_000)); // 6 decimals, like cUSDCMock
const FAR = Number(2n ** 47n);

const Status = { None: 0, Pending: 1, Active: 2, Rejected: 3, Repaid: 4, Defaulted: 5 } as const;

void describe('Accrue — confidential revenue-based credit', () => {
  let wallets: Awaited<ReturnType<typeof viem.getWalletClients>>;
  let merchant: Address, lender: Address, auditor: Address, stranger: Address;
  let customers: Address[];
  let token: Awaited<ReturnType<typeof viem.deployContract<'TestConfidentialUSD'>>>;
  let accrue: Awaited<ReturnType<typeof viem.deployContract<'Accrue'>>>;
  const acct = (a: Address) => ({ account: a });

  async function enc(contract: Address, user: Address, value: bigint) {
    const r = await fhevm.helpers.encryptUint64({ value, contractAddress: contract, userAddress: user });
    return { handle: r.externalEuint64, proof: r.inputProof };
  }
  const dec = (handle: Hex, contract: Address, user: Address) =>
    fhevm.helpers.decryptUint64({ euint64: handle, contractAddress: contract, userAddress: user });
  const balance = async (who: Address) => dec(await token.read.confidentialBalanceOf([who]), token.address, who);

  async function pay(from: Address, amount: bigint) {
    const e = await enc(accrue.address, from, amount);
    await accrue.write.pay([merchant, e.handle, e.proof], acct(from));
  }
  async function revenue(as: Address) {
    const [rolling, lifetime] = await accrue.read.revenueHandles([merchant]);
    return { rolling: await dec(rolling, accrue.address, as), lifetime: await dec(lifetime, accrue.address, as) };
  }
  async function loanHandles(id: bigint) {
    const [requested, principal, owed, escrow, approved, settled, milestone] = await accrue.read.loanHandles([id]);
    return { requested, principal, owed, escrow, approved, settled, milestone };
  }
  async function revealDecision(id: bigint) {
    const { approved } = await loanHandles(id);
    const r = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: approved });
    await accrue.write.revealDecision([id, r.clearValue, r.checkSignaturesArgs.decryptionProof]);
    return r.clearValue;
  }
  async function status(id: bigint) {
    const [, , s] = await accrue.read.loanInfo([id]);
    return s;
  }
  async function createDefaultOffer() {
    // 1x rolling revenue, cap $5,000, 20% of each sale, 8% fee, >=3 distinct payers, >= $1,000 rolling revenue
    await accrue.write.createOffer(
      ['Working capital', 10_000, 2_000, 800, 3, 90, USD(1_000), USD(5_000)],
      acct(lender),
    );
    const e = await enc(accrue.address, lender, USD(10_000));
    await accrue.write.fundOffer([1n, e.handle, e.proof], acct(lender));
  }

  before(async () => {
    // Cold startup can leave the simulated block behind the SDK wall-clock permit.
    await networkHelpers.time.increase(3600);
    wallets = await viem.getWalletClients();
    [merchant, lender, auditor, stranger] = wallets.slice(0, 4).map((w) => getAddress(w.account.address));
    customers = wallets.slice(4, 9).map((w) => getAddress(w.account.address));
  });

  beforeEach(async () => {
    token = await viem.deployContract('TestConfidentialUSD');
    accrue = await viem.deployContract('Accrue', [token.address, DAY, WINDOW, COOLDOWN]);
    for (const who of [lender, merchant, stranger, ...customers]) {
      await token.write.mint([who, USD(50_000)]);
      await token.write.setOperator([accrue.address, FAR], acct(who));
    }
    await accrue.write.registerMerchant(['Ada Bakery'], acct(merchant));
  });

  void describe('confidential payments and revenue', () => {
    void it('books encrypted payments into rolling and lifetime revenue, visible only to the merchant', async () => {
      await pay(customers[0], USD(120));
      await pay(customers[1], USD(80.5));
      const r = await revenue(merchant);
      assert.equal(r.rolling, USD(200.5));
      assert.equal(r.lifetime, USD(200.5));
      assert.equal(await balance(merchant), USD(50_000 + 200.5));
      const info = await accrue.read.merchantInfo([merchant]);
      assert.equal(info[2], 2); // distinct payers are public
      assert.equal(info[3], 2n);
    });

    void it('a stranger cannot decrypt the merchant revenue', async () => {
      await pay(customers[0], USD(500));
      const [rolling] = await accrue.read.revenueHandles([merchant]);
      await assert.rejects(dec(rolling, accrue.address, stranger));
    });

    void it('a payment the payer cannot afford books an encrypted zero, not a fake sale', async () => {
      await pay(customers[0], USD(60_000)); // more than the 50,000 balance
      const r = await revenue(merchant);
      assert.equal(r.rolling, 0n);
      assert.equal(await balance(customers[0]), USD(50_000));
    });

    void it('rejects self-payment and payments to unregistered merchants', async () => {
      const e = await enc(accrue.address, merchant, USD(10));
      await assert.rejects(accrue.write.pay([merchant, e.handle, e.proof], acct(merchant)), /SelfPayment/);
      const e2 = await enc(accrue.address, customers[0], USD(10));
      await assert.rejects(accrue.write.pay([stranger, e2.handle, e2.proof], acct(customers[0])), /NotRegistered/);
    });

    void it('an encrypted input cannot be replayed by someone other than its owner', async () => {
      const e = await enc(accrue.address, customers[0], USD(10));
      await assert.rejects(accrue.write.pay([merchant, e.handle, e.proof], acct(customers[1])));
    });

    void it('expires revenue older than the 30-day window but keeps lifetime revenue', async () => {
      await pay(customers[0], USD(300));
      await networkHelpers.time.increase(Number(DAY * 10n));
      await pay(customers[1], USD(200));
      await networkHelpers.time.increase(Number(DAY * 21n)); // first sale is now 31 days old
      await accrue.write.refreshRevenue([merchant]);
      let r = await revenue(merchant);
      assert.equal(r.rolling, USD(200));
      assert.equal(r.lifetime, USD(500));
      await networkHelpers.time.increase(Number(DAY * 40n));
      await accrue.write.refreshRevenue([merchant]);
      r = await revenue(merchant);
      assert.equal(r.rolling, 0n);
    });

    void it('expires many separate days in one refresh', async () => {
      for (let d = 0; d < 12; d++) {
        await pay(customers[d % customers.length], USD(10 + d));
        await networkHelpers.time.increase(Number(DAY));
      }
      await networkHelpers.time.increase(Number(DAY * 25n)); // all but the last few drop out
      await accrue.write.refreshRevenue([merchant]);
      const r = await revenue(merchant);
      // days 0..11 paid at t0..t0+11d; now t0+37d → window keeps days > 7: days 8..11 → 18+19+20+21
      assert.equal(r.rolling, USD(18 + 19 + 20 + 21));
    });
  });

  void describe('auditor access', () => {
    void it('a granted auditor can read revenue; a revoked auditor cannot read later figures', async () => {
      await pay(customers[0], USD(100));
      await accrue.write.grantAuditor([auditor], acct(merchant));
      const [snapshot] = await accrue.read.auditorSnapshot([merchant, auditor]);
      assert.equal(await dec(snapshot, accrue.address, auditor), USD(100));
      const [live, lifetime] = await accrue.read.revenueHandles([merchant]);
      assert.notEqual(snapshot, live);
      await assert.rejects(dec(live, accrue.address, auditor));
      await assert.rejects(dec(lifetime, accrue.address, auditor));
      await pay(customers[2], USD(12));
      const [updated] = await accrue.read.revenueHandles([merchant]);
      await assert.rejects(dec(updated, accrue.address, auditor));
      assert.equal(await dec(snapshot, accrue.address, auditor), USD(100));
      await accrue.write.revokeAuditor([auditor], acct(merchant));
      await pay(customers[1], USD(50));
      const [rolling] = await accrue.read.revenueHandles([merchant]);
      await assert.rejects(dec(rolling, accrue.address, auditor));
      assert.deepEqual(await accrue.read.auditorsOf([merchant]), []);
    });
  });

  void it('retains short merchant delivery and permits only the recipient to recover the remainder', async () => {
    const initial = await balance(merchant);
    await token.write.setShortDelivery([true]);
    await pay(customers[0], USD(50));
    assert.equal((await balance(merchant)) - initial, USD(25));
    const residual = await accrue.read.pendingPayout([merchant]);
    assert.equal(await dec(residual, accrue.address, merchant), USD(25));
    await assert.rejects(dec(residual, accrue.address, stranger));
    await token.write.setShortDelivery([false]);
    await accrue.write.retryPayout(acct(merchant));
    await accrue.write.retryPayout(acct(merchant));
    assert.equal((await balance(merchant)) - initial, USD(50));
  });

  void it('isolates provider-authorized invoices from open demo traffic', async () => {
    const pilot = await viem.deployContract('InvoiceAccrue', [token.address, auditor]);
    await pilot.write.registerMerchant(['Shop'], acct(merchant));
    const payer = customers[0];
    await token.write.setOperator([pilot.address, FAR], acct(payer));
    const a = await enc(pilot.address, payer, USD(50));
    const id = ('0x' + '01'.repeat(32)) as Hex;
    const request = [id, payer, merchant, a.handle, BigInt(FAR)] as const;
    const payment = [merchant, a.handle, a.proof] as const;
    await assert.rejects(pilot.write.pay(payment, acct(payer)), /InvalidInvoice/);
    await assert.rejects(pilot.write.authorizeInvoice(request, acct(payer)), /NotProvider/);
    await pilot.write.authorizeInvoice(request, acct(auditor));
    await assert.rejects(pilot.write.pay(payment, acct(stranger)), /InvalidInvoice/);
    await pilot.write.pay(payment, acct(payer));
    await assert.rejects(pilot.write.pay(payment, acct(payer)), /InvalidInvoice/);
    const other = await enc(pilot.address, payer, USD(25));
    await assert.rejects(
      pilot.write.authorizeInvoice([id, payer, merchant, other.handle, BigInt(FAR)], acct(auditor)),
      /InvalidInvoice/,
    );
    const [rolling] = await pilot.read.revenueHandles([merchant]);
    assert.equal(await dec(rolling, pilot.address, merchant), USD(50));
    assert.equal((await revenue(merchant)).rolling, 0n);
  });

  void it('counts a funded wallet once and never qualifies zero transfers', async () => {
    await createDefaultOffer();
    await pay(customers[0], USD(1500));
    await pay(customers[0], USD(300));
    await pay(customers[1], USD(200));
    await pay(customers[2], USD(90000));
    const draw = async () => {
      const e = await enc(accrue.address, merchant, USD(500));
      await accrue.write.requestAdvance([1n, e.handle, e.proof], acct(merchant));
    };
    await draw();
    assert.equal(await revealDecision(1n), false);
    await networkHelpers.time.increase(Number(COOLDOWN));
    await pay(customers[2], USD(10));
    await draw();
    assert.equal(await revealDecision(2n), true);
  });

  void it('delivers the complete demo advance from sales only and reconciles both parties', async () => {
    await createDefaultOffer();
    await pay(customers[0], USD(500));
    await pay(customers[1], USD(300));
    await pay(customers[2], USD(200));
    const e = await enc(accrue.address, merchant, USD(400));
    await accrue.write.requestAdvance([1n, e.handle, e.proof], acct(merchant));
    assert.equal(await revealDecision(1n), true);
    const start = await balance(merchant);
    for (const amount of [1000, 1160]) await pay(customers[3], USD(amount));
    assert.equal((await balance(merchant)) - start, USD(1728));
    await accrue.write.requestSettlement([1n]);
    const proof = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: (await loanHandles(1n)).settled });
    await accrue.write.finalizeSettlement([1n, true, proof.checkSignaturesArgs.decryptionProof]);
    const initial = await balance(lender);
    await accrue.write.claimRepayments([1n], acct(lender));
    assert.equal((await balance(lender)) - initial, USD(432));
    await accrue.write.retryPayout(acct(lender));
    assert.equal((await balance(lender)) - initial, USD(432));
  });

  void it('does not round two fifths up to the halfway milestone', async () => {
    await createDefaultOffer();
    for (const payer of customers.slice(0, 3)) await pay(payer, USD(500));
    const e = await enc(accrue.address, merchant, 5n);
    await accrue.write.requestAdvance([1n, e.handle, e.proof], acct(merchant));
    await revealDecision(1n);
    await pay(customers[4], 10n);
    await accrue.write.requestMilestone([1n, 5000], acct(lender));
    const m = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: (await loanHandles(1n)).milestone });
    assert.equal(m.clearValue, false);
  });

  void describe('advances', () => {
    beforeEach(async () => {
      await createDefaultOffer();
      await pay(customers[0], USD(1_500));
      await pay(customers[1], USD(1_000));
      await pay(customers[2], USD(500)); // rolling = $3,000 from 3 distinct payers
    });

    void it('approves an advance within the encrypted limit, without revealing revenue to the lender', async () => {
      const e = await enc(accrue.address, merchant, USD(2_000));
      await accrue.write.requestAdvance([1n, e.handle, e.proof], acct(merchant));
      assert.equal(await status(1n), Status.Pending);
      assert.equal(await revealDecision(1n), true);
      assert.equal(await status(1n), Status.Active);

      const h = await loanHandles(1n);
      assert.equal(await dec(h.principal, accrue.address, lender), USD(2_000));
      await assert.rejects(dec(h.owed, accrue.address, lender));
      assert.equal(await dec(h.owed, accrue.address, merchant), USD(2_160)); // +8% fee
      assert.equal(await balance(merchant), USD(50_000 + 3_000 + 2_000));
      const [rolling] = await accrue.read.revenueHandles([merchant]);
      await assert.rejects(dec(rolling, accrue.address, lender));
    });

    void it('over-limit request disburses an encrypted zero and the public bit is false', async () => {
      const e = await enc(accrue.address, merchant, USD(4_000)); // limit is $3,000
      await accrue.write.requestAdvance([1n, e.handle, e.proof], acct(merchant));
      assert.equal(await revealDecision(1n), false);
      assert.equal(await status(1n), Status.Rejected);
      assert.equal(await balance(merchant), USD(53_000));
      assert.equal(await dec(await accrue.read.offerLiquidity([1n]), accrue.address, lender), USD(10_000));
    });

    void it('below the revenue threshold is rejected even for a tiny amount', async () => {
      await accrue.write.createOffer(['Growth', 10_000, 2_000, 500, 3, 90, USD(5_000), USD(5_000)], acct(lender));
      const f = await enc(accrue.address, lender, USD(5_000));
      await accrue.write.fundOffer([2n, f.handle, f.proof], acct(lender));
      const e = await enc(accrue.address, merchant, USD(1));
      await accrue.write.requestAdvance([2n, e.handle, e.proof], acct(merchant));
      assert.equal(await revealDecision(1n), false);
    });

    void it('cannot borrow more than the lender funded', async () => {
      await accrue.write.createOffer(['Small', 20_000, 2_000, 500, 3, 90, USD(100), USD(5_000)], acct(lender));
      const f = await enc(accrue.address, lender, USD(500));
      await accrue.write.fundOffer([2n, f.handle, f.proof], acct(lender));
      const e = await enc(accrue.address, merchant, USD(800));
      await accrue.write.requestAdvance([2n, e.handle, e.proof], acct(merchant));
      assert.equal(await revealDecision(1n), false);
    });

    void it('blocks a second draw while a loan is open, and enforces the application cooldown', async () => {
      const e = await enc(accrue.address, merchant, USD(4_000));
      await accrue.write.requestAdvance([1n, e.handle, e.proof], acct(merchant));
      const e2 = await enc(accrue.address, merchant, USD(1_000));
      await assert.rejects(accrue.write.requestAdvance([1n, e2.handle, e2.proof], acct(merchant)), /LoanOutstanding/);
      await revealDecision(1n); // rejected → line freed
      await assert.rejects(accrue.write.requestAdvance([1n, e2.handle, e2.proof], acct(merchant)), /CooldownActive/);
      await networkHelpers.time.increase(Number(COOLDOWN));
      const e3 = await enc(accrue.address, merchant, USD(1_000));
      await accrue.write.requestAdvance([1n, e3.handle, e3.proof], acct(merchant));
      assert.equal(await revealDecision(2n), true);
    });

    void it('requires the minimum number of distinct payers (anti wash-trading)', async () => {
      await accrue.write.createOffer(['Strict', 10_000, 2_000, 500, 10, 90, USD(100), USD(5_000)], acct(lender));
      const e = await enc(accrue.address, merchant, USD(100));
      const funding = await enc(accrue.address, lender, USD(5000));
      await accrue.write.fundOffer([2n, funding.handle, funding.proof], acct(lender));
      await accrue.write.requestAdvance([2n, e.handle, e.proof], acct(merchant));
      assert.equal(await revealDecision(1n), false);
    });

    void it('rejects a forged decision reveal', async () => {
      const e = await enc(accrue.address, merchant, USD(4_000));
      await accrue.write.requestAdvance([1n, e.handle, e.proof], acct(merchant));
      const { approved } = await loanHandles(1n);
      const r = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: approved });
      await assert.rejects(accrue.write.revealDecision([1n, true, r.checkSignaturesArgs.decryptionProof]));
      await revealDecision(1n);
      await assert.rejects(
        accrue.write.revealDecision([1n, false, r.checkSignaturesArgs.decryptionProof]),
        /WrongStatus/,
      );
    });

    void it('the lender cannot pay the borrower to fake revenue', async () => {
      const e = await enc(accrue.address, merchant, USD(1_000));
      await accrue.write.requestAdvance([1n, e.handle, e.proof], acct(merchant));
      const p = await enc(accrue.address, lender, USD(100));
      await assert.rejects(accrue.write.pay([merchant, p.handle, p.proof], acct(lender)), /LenderCannotPayBorrower/);
    });
  });

  void describe('self-enforcing repayment', () => {
    beforeEach(async () => {
      await createDefaultOffer();
      await pay(customers[0], USD(1_500));
      await pay(customers[1], USD(1_000));
      await pay(customers[2], USD(500));
      const e = await enc(accrue.address, merchant, USD(1_000));
      await accrue.write.requestAdvance([1n, e.handle, e.proof], acct(merchant));
      await revealDecision(1n); // owed = 1,080
    });

    void it('splits each sale under encryption until the advance plus fee is repaid, then settles', async () => {
      const before = await balance(merchant);
      await pay(customers[3], USD(2_000)); // 20% = 400 to escrow
      let h = await loanHandles(1n);
      assert.equal(await dec(h.owed, accrue.address, merchant), USD(680));
      assert.equal(await dec(h.escrow, accrue.address, merchant), USD(400));
      assert.equal((await balance(merchant)) - before, USD(1_600));

      await pay(customers[4], USD(5_000)); // 20% = 1,000 but capped at the 680 still owed
      h = await loanHandles(1n);
      assert.equal(await dec(h.owed, accrue.address, merchant), 0n);
      assert.equal(await dec(h.escrow, accrue.address, merchant), USD(1_080));
      assert.equal((await balance(merchant)) - before, USD(1_600 + 4_320));

      await accrue.write.requestSettlement([1n]);
      const s = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: (await loanHandles(1n)).settled });
      assert.equal(s.clearValue, true);
      await accrue.write.finalizeSettlement([1n, true, s.checkSignaturesArgs.decryptionProof]);
      assert.equal(await status(1n), Status.Repaid);
      assert.equal((await accrue.read.merchantInfo([merchant]))[4], 1n);

      const lenderBefore = await balance(lender);
      await accrue.write.claimRepayments([1n], acct(lender));
      assert.equal((await balance(lender)) - lenderBefore, USD(1_080));
      await assert.rejects(accrue.write.claimRepayments([1n], acct(lender)), /AlreadyClaimed|WrongStatus/);

      // after repayment, sales go 100% to the merchant
      const b2 = await balance(merchant);
      await pay(customers[0], USD(100));
      assert.equal((await balance(merchant)) - b2, USD(100));
    });

    void it('the lender cannot see per-sale repayments (escrow is merchant-only)', async () => {
      await pay(customers[3], USD(500));
      const h = await loanHandles(1n);
      await assert.rejects(dec(h.escrow, accrue.address, lender));
      await assert.rejects(dec(h.owed, accrue.address, lender));
      await assert.rejects(dec(h.requested, accrue.address, lender));
      await pay(customers[4], USD(50));
      const after = await loanHandles(1n);
      await assert.rejects(dec(after.owed, accrue.address, lender));
      assert.equal(await dec(after.owed, accrue.address, merchant), USD(970));
    });

    void it('settlement before full repayment reveals only "not yet" and keeps the loan active', async () => {
      await pay(customers[3], USD(500));
      await accrue.write.requestSettlement([1n]);
      const s = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: (await loanHandles(1n)).settled });
      await accrue.write.finalizeSettlement([1n, false, s.checkSignaturesArgs.decryptionProof]);
      assert.equal(await status(1n), Status.Active);
      await assert.rejects(accrue.write.claimRepayments([1n], acct(lender)), /WrongStatus/);
    });

    void it('lender learns progress only as milestone bits', async () => {
      await pay(customers[3], USD(3_000)); // repays 600 of 1,080 → 55%
      for (const [pct, expected] of [
        [2_500, true],
        [5_000, true],
        [7_500, false],
      ] as const) {
        await accrue.write.requestMilestone([1n, pct], acct(lender));
        const m = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: (await loanHandles(1n)).milestone });
        assert.equal(m.clearValue, expected, `milestone ${String(pct)}`);
        await accrue.write.revealMilestone([1n, m.clearValue, m.checkSignaturesArgs.decryptionProof]);
      }
      const info = await accrue.read.loanInfo([1n]);
      assert.equal(info[5], 3); // 25% and 50% reached
      await assert.rejects(accrue.write.requestMilestone([1n, 2_500], acct(lender)), /InvalidMilestone/);
      await assert.rejects(accrue.write.requestMilestone([1n, 7_500], acct(stranger)), /NotLender/);
    });

    void it('merchant can repay early from their balance', async () => {
      const e = await enc(accrue.address, merchant, USD(5_000)); // capped at 1,080 owed
      await accrue.write.repayEarly([1n, e.handle, e.proof], acct(merchant));
      const h = await loanHandles(1n);
      assert.equal(await dec(h.owed, accrue.address, merchant), 0n);
      assert.equal(await dec(h.escrow, accrue.address, merchant), USD(1_080));
    });

    void it('invalidates a pending default proof on payoff and protects an unfinalized paid loan', async () => {
      await networkHelpers.time.increase(Number(DAY * 91n));
      await accrue.write.requestSettlement([1n]);
      const old = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: (await loanHandles(1n)).settled });
      const e = await enc(accrue.address, merchant, USD(1080));
      await accrue.write.repayEarly([1n, e.handle, e.proof], acct(merchant));
      await assert.rejects(
        accrue.write.markDefault([1n, old.checkSignaturesArgs.decryptionProof], acct(lender)),
        /MissingSettlement/,
      );
      await accrue.write.requestSettlement([1n]);
      const paid = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: (await loanHandles(1n)).settled });
      assert.equal(paid.clearValue, true);
      await assert.rejects(accrue.write.markDefault([1n, paid.checkSignaturesArgs.decryptionProof], acct(lender)));
      await accrue.write.finalizeSettlement([1n, true, paid.checkSignaturesArgs.decryptionProof], acct(stranger));
      assert.equal(await status(1n), Status.Repaid);
    });

    void it('default: only the lender, only after the term, and they recover what was repaid', async () => {
      await pay(customers[3], USD(1_000)); // 200 repaid
      await assert.rejects(accrue.write.markDefault([1n, '0x'], acct(lender)), /TermNotOver/);
      await networkHelpers.time.increase(Number(DAY * 91n));
      await assert.rejects(accrue.write.markDefault([1n, '0x'], acct(stranger)), /NotLender/);
      await assert.rejects(accrue.write.markDefault([1n, '0x'], acct(lender)), /MissingSettlement/);
      await accrue.write.requestSettlement([1n]);
      const result = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: (await loanHandles(1n)).settled });
      assert.equal(result.clearValue, false);
      await accrue.write.markDefault([1n, result.checkSignaturesArgs.decryptionProof], acct(lender));
      assert.equal(await status(1n), Status.Defaulted);
      const before = await balance(lender);
      await accrue.write.claimRepayments([1n], acct(lender));
      assert.equal((await balance(lender)) - before, USD(200));
    });
  });

  void describe('revenue proofs (selective disclosure)', () => {
    beforeEach(async () => {
      await pay(customers[0], USD(700));
      await pay(customers[1], USD(500)); // rolling = $1,200
    });
    async function reveal(id: bigint) {
      const info = await accrue.read.proofInfo([id]);
      const r = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: info[7] });
      await accrue.write.revealProof([id, r.clearValue, r.checkSignaturesArgs.decryptionProof]);
      return { value: r.clearValue, proof: r.checkSignaturesArgs.decryptionProof };
    }

    void it('proves revenue >= threshold as one public bit, never the figure', async () => {
      await accrue.write.proveRevenueAtLeast([USD(1_000), stranger, 'Shop lease application'], acct(merchant));
      await accrue.write.proveRevenueAtLeast([USD(5_000), stranger, 'Supplier credit'], acct(merchant));
      assert.equal((await reveal(1n)).value, true);
      assert.equal((await reveal(2n)).value, false);
      const info = await accrue.read.proofInfo([1n]);
      assert.equal(info[4], true);
      assert.equal(info[5], true);
      assert.equal(info[6], 'Shop lease application');
      assert.deepEqual(await accrue.read.proofsOf([merchant]), [1n, 2n]);
      const [rolling] = await accrue.read.revenueHandles([merchant]);
      await assert.rejects(dec(rolling, accrue.address, stranger));
    });

    void it('only a registered merchant can prove things about their own revenue', async () => {
      await assert.rejects(
        accrue.write.proveRevenueAtLeast([USD(1), merchant, 'probe'], acct(stranger)),
        /NotRegistered/,
      );
    });

    void it('rejects a forged answer and a second reveal', async () => {
      await accrue.write.proveRevenueAtLeast([USD(5_000), stranger, 'Grant'], acct(merchant));
      const info = await accrue.read.proofInfo([1n]);
      const r = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: info[7] });
      await assert.rejects(accrue.write.revealProof([1n, true, r.checkSignaturesArgs.decryptionProof]));
      await accrue.write.revealProof([1n, false, r.checkSignaturesArgs.decryptionProof]);
      await assert.rejects(
        accrue.write.revealProof([1n, false, r.checkSignaturesArgs.decryptionProof]),
        /AlreadyRevealed/,
      );
    });
  });

  void describe('lender liquidity', () => {
    void it('withdraws at most the encrypted liquidity available', async () => {
      await createDefaultOffer();
      const before = await balance(lender);
      const e = await enc(accrue.address, lender, USD(99_999));
      await accrue.write.withdrawLiquidity([1n, e.handle, e.proof], acct(lender));
      assert.equal((await balance(lender)) - before, USD(10_000));
      assert.equal(await dec(await accrue.read.offerLiquidity([1n]), accrue.address, lender), 0n);
    });

    void it('only the offer owner can fund, withdraw or pause it; paused offers take no requests', async () => {
      await createDefaultOffer();
      const e = await enc(accrue.address, stranger, USD(1));
      await assert.rejects(accrue.write.withdrawLiquidity([1n, e.handle, e.proof], acct(stranger)), /NotLender/);
      await assert.rejects(accrue.write.setOfferActive([1n, false], acct(stranger)), /NotLender/);
      await accrue.write.setOfferActive([1n, false], acct(lender));
      const r = await enc(accrue.address, merchant, USD(1));
      await assert.rejects(accrue.write.requestAdvance([1n, r.handle, r.proof], acct(merchant)), /OfferInactive/);
    });

    void it('rejects nonsensical terms', async () => {
      await assert.rejects(
        accrue.write.createOffer(['Bad', 0, 2_000, 800, 3, 90, USD(1_000), USD(5_000)], acct(lender)),
        /InvalidTerms/,
      );
      await assert.rejects(
        accrue.write.createOffer(['Bad', 10_000, 9_000, 800, 3, 90, USD(1_000), USD(5_000)], acct(lender)),
        /InvalidTerms/,
      );
    });
  });

  void describe('regression: advance on the day old sales expire', () => {
    // Found in review: _advance replaced the rolling-revenue handle without granting access to it, so every
    // later payment to the merchant reverted and the merchant could no longer unseal their revenue.
    for (const [label, setup] of [
      [
        'a 30-day-old sale drops out',
        async () => {
          await pay(customers[0], USD(500));
          await pay(customers[1], USD(500));
          await pay(customers[2], USD(500));
          await networkHelpers.time.increase(Number(DAY * 20n));
          await pay(customers[3], USD(400));
          await networkHelpers.time.increase(Number(DAY * 11n)); // first three sales are now 31 days old
        },
      ],
      [
        'the whole window expires',
        async () => {
          await pay(customers[0], USD(500));
          await pay(customers[1], USD(500));
          await pay(customers[2], USD(500));
          await networkHelpers.time.increase(Number(DAY * 40n));
        },
      ],
    ] as const) {
      void it(`${label}: payments and unsealing still work after the request`, async () => {
        await accrue.write.createOffer(['Any revenue', 10_000, 2_000, 800, 3, 90, 0n, USD(5_000)], acct(lender));
        const f = await enc(accrue.address, lender, USD(10_000));
        await accrue.write.fundOffer([1n, f.handle, f.proof], acct(lender));
        await setup();
        const e = await enc(accrue.address, merchant, USD(100));
        await accrue.write.requestAdvance([1n, e.handle, e.proof], acct(merchant));
        const expected = label.startsWith('a 30') ? USD(400) : 0n;
        assert.equal((await revenue(merchant)).rolling, expected);
        await pay(customers[4], USD(50)); // reverted before the fix
        assert.equal((await revenue(merchant)).rolling, expected + USD(50));
      });
    }
  });

  void describe('payment records (history kept in the contract)', () => {
    void it('stores every payment with payer, time, block, first-time flag and the sealed amount', async () => {
      const h1 = await (async () => {
        const e = await enc(accrue.address, customers[0], USD(120));
        return accrue.write.pay([merchant, e.handle, e.proof], acct(customers[0]));
      })();
      await pay(customers[0], USD(30));
      await pay(customers[1], USD(80));
      const pc = await viem.getPublicClient();
      const rc1 = await pc.getTransactionReceipt({ hash: h1 });
      const first = (await accrue.read.payment([merchant, 1n])) as {
        payer: Address;
        at: number;
        blockNumber: bigint | number;
        firstTime: boolean;
        amount: Hex;
      };
      assert.equal(getAddress(first.payer), customers[0]);
      assert.equal(first.firstTime, true);
      assert.equal(BigInt(first.blockNumber), rc1.blockNumber);
      assert.equal(BigInt(first.at), (await pc.getBlock({ blockNumber: rc1.blockNumber })).timestamp);
      // the merchant and that payer can unseal the amount; nobody else can
      assert.equal(await dec(first.amount, accrue.address, merchant), USD(120));
      assert.equal(await dec(first.amount, accrue.address, customers[0]), USD(120));
      await assert.rejects(dec(first.amount, accrue.address, customers[1]));
      await assert.rejects(dec(first.amount, accrue.address, stranger));

      const all = (await accrue.read.paymentsOf([merchant, 1n, 10n])) as readonly {
        payer: Address;
        firstTime: boolean;
        amount: Hex;
      }[];
      assert.equal(all.length, 3);
      assert.deepEqual(
        all.map((p) => [getAddress(p.payer), p.firstTime]),
        [
          [customers[0], true],
          [customers[0], false],
          [customers[1], true],
        ],
      );
      assert.equal(await dec(all[2].amount, accrue.address, merchant), USD(80));
      const page = await accrue.read.paymentsOf([merchant, 2n, 1n]);
      assert.equal(page.length, 1);
      assert.equal((await accrue.read.paymentsOf([merchant, 4n, 10n])).length, 0);
      await assert.rejects(accrue.read.payment([merchant, 0n]), /UnknownPayment/);
      await assert.rejects(accrue.read.payment([merchant, 4n]), /UnknownPayment/);
      assert.equal((await accrue.read.merchantInfo([merchant]))[3], 3n); // paymentCount matches the records
    });

    void it('records an unaffordable payment as the encrypted zero that actually moved', async () => {
      await pay(customers[0], USD(60_000));
      const r = (await accrue.read.payment([merchant, 1n])) as { amount: Hex };
      assert.equal(await dec(r.amount, accrue.address, merchant), 0n);
    });
  });

  void describe('activity blocks (public feed index)', () => {
    void it('records each block where Accrue changed state, once, oldest first', async () => {
      const pc = await viem.getPublicClient();
      const start = await accrue.read.activityCount(); // registerMerchant in beforeEach
      assert.equal(start, 1n);
      const hashes: Hex[] = [];
      const e = await enc(accrue.address, customers[0], USD(10));
      hashes.push(await accrue.write.pay([merchant, e.handle, e.proof], acct(customers[0])));
      hashes.push(await accrue.write.createOffer(['Feed', 10_000, 2_000, 800, 1, 90, 0n, USD(100)], acct(lender)));
      await accrue.write.refreshRevenue([merchant]); // changes no public record, adds no entry
      const count = await accrue.read.activityCount();
      assert.equal(count, 3n);
      const blocks = await accrue.read.activityBlocks([1n, 10n]);
      const expected = await Promise.all(
        hashes.map(async (h) => (await pc.getTransactionReceipt({ hash: h })).blockNumber),
      );
      assert.deepEqual(blocks.map(BigInt), expected);
      assert.equal((await accrue.read.activityBlocks([5n, 10n])).length, 0);
    });
  });

  void describe('amounts follow what actually moved (rule 4)', () => {
    void it('liquidity drops by the advance actually sent; after a claim the merchant can still read the escrow', async () => {
      await createDefaultOffer(); // $10,000 liquidity
      await pay(customers[0], USD(1_500));
      await pay(customers[1], USD(1_000));
      await pay(customers[2], USD(500));
      const e = await enc(accrue.address, merchant, USD(1_000));
      await accrue.write.requestAdvance([1n, e.handle, e.proof], acct(merchant));
      await revealDecision(1n);
      assert.equal(await dec(await accrue.read.offerLiquidity([1n]), accrue.address, lender), USD(9_000));
      const r = await enc(accrue.address, merchant, USD(1_080));
      await accrue.write.repayEarly([1n, r.handle, r.proof], acct(merchant));
      await accrue.write.requestSettlement([1n]);
      const s = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: (await loanHandles(1n)).settled });
      await accrue.write.finalizeSettlement([1n, s.clearValue, s.checkSignaturesArgs.decryptionProof]);
      const before = await balance(lender);
      await accrue.write.claimRepayments([1n], acct(lender));
      assert.equal((await balance(lender)) - before, USD(1_080));
      assert.equal(await dec((await loanHandles(1n)).escrow, accrue.address, merchant), 0n); // refused before
      await assert.rejects(dec((await loanHandles(1n)).escrow, accrue.address, lender));
    });
  });
});

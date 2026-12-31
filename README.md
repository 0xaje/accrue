# Accrue

**Private working capital with Zama FHE on BNB Smart Chain testnet.**

Ada needs flour before the holiday rush. She can show that her sales meet a lender’s threshold without publishing her ledger. As customers pay through Accrue, a contractual share pays down her advance. Sales outside Accrue do not service it.

BNB Privacy Hackathon · Zama · testnet only · no real funds

Zama lets the contract check eligibility and split repayments on encrypted amounts. Anyone can inspect transactions and published decisions. Wallet addresses and timing remain public. The demo uses test tokens and requires no external payment account.

## Start here

**[Try the guided demo](https://accrue-credit.vercel.app/judge)** · No wallet required.

1. Compare Merchant and Public on the first payment. Switching roles illustrates permissions using disclosed sample amounts. It does not decrypt live data.
2. Follow the recorded loan through step 6. Choose **Verify transaction** on any step to inspect its BSC testnet receipt. The explorer shows activity. Only an authorised wallet can read a private amount.
3. In step 7, change the request from $400 to $250. The simulated repayment budget is $300 and the smaller request costs $270 including fees. Enter a $150 refund. The budget drops to $210 and the decision flips back to declined. This is a local calculation.

The $250 example starts with $500 in sales. The separate two-day affordability test targets $400 in net sales, where the same $250 request would exceed the $222.22 whole-cent cap. See [release progress](docs/PROGRESS.md) for what has been confirmed onchain.

- [Use a test wallet](https://accrue-credit.vercel.app/demo) on open v2. Its simulator produces actual testnet payments, which do not establish commercial revenue.
- [Inspect the verified revenue pilots](https://accrue-credit.vercel.app/verified). Both use synthetic orders and separate testnet contracts. Only the upgraded pilot enforces the encrypted repayment cap.
- [Check the code](contracts/contracts/Accrue.sol) · [Verified sales rules](contracts/contracts/VerifiedAccrue.sol) · [Privacy matrix](docs/PRIVACY.md) · [Reproduce the tests](#local-checks)

## Five questions about the design

**Can a merchant manufacture sales?** A merchant can circulate test funds on open v2. The verified pilot requires an issuer to match a settled payment to a distinct order. The ledger subtracts refunds, excludes lender payments and checks trading days and buyer concentration. Wallets do not prove independent customers. An issuer still has to validate the underlying orders and investigate collusion. [Trust model and limits](docs/PROCESSOR.md)

**Why use Zama instead of a private database?** A database operator could run a similar lending policy but would normally see the sales. Here, the contract applies public rules to encrypted values. It checks signed results against the stored encrypted handles. Observers can inspect the contract and outcomes without seeing the ledger amounts. The simulated issuer knows the test orders it confirms.

**What if payments move elsewhere?** Only payments routed through Accrue automatically service the debt. A 20% share of $500 per month projects $300 over 90 days. With an 8% fee, that supports at most $277.77 in whole cents. The calculation assumes the same sales pace. Diversion, refunds or a slowdown can leave unpaid debt. [Try a slowdown](https://accrue-credit.vercel.app/sandbox)

**What does this add to private payments?** A business can use its encrypted sales to qualify for financing. The contract also splits future payments under encryption. Publishing a $200 debt reduction at a known 20% rate would reveal a $1,000 sale before the final payment. V2 restricts the changing balance to the merchant. Public milestones, timestamps and wallet addresses still allow some inference.

**Which results are real?** The [open v2 replay](https://accrue-credit.vercel.app/evidence) used test tokens on BSC testnet. Its $400 approval predates the verified pilot’s affordability rule. The simulator rejects that same amount under the new assumptions. The evidence below separates each deployment.

## What the contract computes

1. The browser encrypts a payment. Accrue books the ERC-7984 amount actually received and maintains rolling UTC-day buckets. A mined receipt can contain zero. Always unseal the amount before fulfilling an order.
2. The merchant publishes a threshold proof or requests an encrypted advance. Public terms cover a revenue floor, ratio, cap, fee, lifetime funded wallets, repayment share and term. The contract checks eligibility, liquidity and positive principal under FHE. It verifies public results against stored handles with Zama KMS signatures.
3. Each routed sale services the loan up to the remaining debt. Repayments accumulate in escrow. The lender sees funded principal, public progress bits and the final collection. The merchant sees the running balance. A fresh signed debt check is required for default.
4. VerifiedAccrue checks encrypted amounts supplied by the test issuer after transfer. An earlier InvoiceAccrue prototype accepts only preauthorized handles. It has its own ledger. The open demo accepts simulated payments and cannot establish genuine business activity.

## Evidence

| Version | What was demonstrated | Where to check |
|---|---|---|
| Current verified pilot | Encrypted affordability cap deployed. The first-day request was declined. The live two-day cap comparison is pending. | [Deployment](deployments/affordability-bsc-testnet.json) and [first-day test](deployments/affordability-run.json) |
| Original verified pilot | Day one declined. Day two approved $50, routed $54 from $270, settled and collected. Synthetic issuer. Both days precede the affordability upgrade. | [Day one](deployments/verified-run.json) and [day two](deployments/verified-second-day.json) |
| v1 · BSC testnet | $500 sales, $900 rejection, $400 advance, $200 automatically collected and $232 repaid early | [Archived run](web/lib/replay-v1.json) |
| v2 · BSC testnet | $900 denied, $400 approved, $432 repaid from two sales and collected. Lender denied access to changing debt before and after the first repayment. | [33 transactions](deployments/bsc-testnet-e2e.json) · [Gas](docs/GAS.md) |
| v2 · local mock | $400 principal, 8% fee, $2,160 of later sales, $432 paid entirely from sales and $1,728 retained | [Hardhat tests](contracts/test/Accrue.ts) |

The sample amounts are voluntarily disclosed test figures. All accounts, timing, offer terms and activity counts are public. See [limitations](docs/SECURITY.md) before interpreting the results.

## Local checks

Use Node 24 and npm 11. The production web build loads Google Fonts. The mock tests require no signing wallet.

```sh
cd contracts
npm ci
npm test
npm run build:ts
npm run lint:ts
node --test scripts/provider.test.mjs scripts/pilot-journal.test.mjs
cd ../web
npm ci
npm run abi
npm test
npm run typecheck
npm run build
npm run start
```

Run `node scripts/check-pilot.mjs` from `contracts` to compare the public evidence with BSC testnet. No wallet is needed. [Production gaps](docs/MAINNET.md) · [Deployment checklist](docs/RELEASE.md) · [Pilot field validation](docs/FIELD-TRIAL.md) · [Submission materials](docs/SUBMISSION.md).

Run the production browser tests with the server stopped. See [.github/workflows/checks.yml](.github/workflows/checks.yml) for the Chromium setup. Use the dedicated [release instructions](docs/RELEASE.md) for the testnet runner.

MIT · [License](LICENSE)

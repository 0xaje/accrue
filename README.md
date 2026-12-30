# Accrue

**Working capital against encrypted sales on BNB Smart Chain.**

Ada needs flour before the holiday rush. She can show that her sales meet a lender’s threshold without publishing her ledger. As customers pay through Accrue, a contractual share pays down her advance. Sales outside Accrue do not service it.

BNB Privacy Hackathon · Zama · testnet only · no real funds

## Start here

- **[Financing sandbox](https://accrue-credit.vercel.app/sandbox)** · Try a refund, customer concentration and a slow month without a wallet.
- **[Processor pilot](https://accrue-credit.vercel.app/verified)** · Separate capped ledger for test sales confirmed by an issuer. [Rules and operations](docs/PROCESSOR.md) · [Field trial and pitch](docs/FIELD-TRIAL.md).
- **Open v2** · Existing payments, proofs and advances remain on their original contract. Ordinary demo receipts cannot qualify for the separate pilot.


- **[V2 on BSC testnet](https://testnet.bscscan.com/address/0x5ec478c8651697d3655ce57f2a548d8a959c788a)** — run locally and open [/judge](http://localhost:3000/judge) for a wallet-free replay. [/planner](http://localhost:3000/planner) compares borrowing capacity and projected payoff. [/demo](http://localhost:3000/demo) is the interactive walkthrough for connected wallets.
- **Published v1** — [website](https://accrue-credit.vercel.app) · [recorded transactions](https://accrue-credit.vercel.app/evidence) · [BscScan](https://testnet.bscscan.com/address/0x2594222d35d2a6366f82df6d0d421976e0b745f0#code). V1 permitted lenders to decrypt changing debt, which could reveal individual sales. The v2 client treats the old address as read-only.
- **Release status** — [deployment checklist](docs/RELEASE.md) · [privacy matrix](docs/PRIVACY.md) · [submission drafts](docs/SUBMISSION.md). [Sourcify verification](https://sourcify.dev/server/v2/contract/97/0x5ec478c8651697d3655ce57f2a548d8a959c788a) matches creation and runtime bytecode.

## What the contract computes

1. The browser encrypts a payment. Accrue books the ERC-7984 amount actually received and maintains rolling UTC-day buckets. A mined receipt can contain zero. Always unseal the amount before fulfilling an order.
2. The merchant publishes a threshold proof or requests an encrypted advance. Public terms cover a revenue floor, ratio, cap, fee, lifetime funded wallets, repayment share and term. The contract checks eligibility, liquidity and positive principal under FHE. It verifies public results against stored handles with Zama KMS signatures.
3. Each routed sale services the loan up to the remaining debt. Repayments accumulate in escrow. The lender sees funded principal, public progress bits and the final collection. The merchant sees the running balance. A fresh signed debt check is required for default.
4. VerifiedAccrue checks processor records after transfer. An earlier InvoiceAccrue prototype accepts only preauthorized handles. It has its own ledger. The open demo accepts simulated payments and cannot establish genuine business activity.

## Evidence

| Version | What was demonstrated | Where to check |
|---|---|---|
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
cd ../web
npm ci
npm run abi
npm test
npm run typecheck
npm run build
npm run start
```

Run the production browser tests with the server stopped. See [.github/workflows/checks.yml](.github/workflows/checks.yml) for the Chromium setup. Use the dedicated [release instructions](docs/RELEASE.md) for the testnet runner.

MIT · [License](LICENSE)

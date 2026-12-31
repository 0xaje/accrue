# Accrue

**Working capital against encrypted sales on BNB Smart Chain.**

Ada needs flour before the holiday rush. She can show that her sales meet a lender’s threshold without publishing her ledger. As customers pay through Accrue, a contractual share pays down her advance. Sales outside Accrue do not service it.

BNB Privacy Hackathon · Zama · testnet only · no real funds

## Start here

- **[Financing sandbox](https://accrue-credit.vercel.app/sandbox)** · Try a refund, customer concentration and a slow month without a wallet.
- **[Processor pilot](https://accrue-credit.vercel.app/verified)** · Separate capped ledger for test sales confirmed by an issuer. [Rules and operations](docs/PROCESSOR.md) · [Field trial and pitch](docs/FIELD-TRIAL.md).
- **Open v2** · Existing payments, proofs and advances remain on their original contract. Ordinary demo receipts cannot qualify for the separate pilot.


- **[Start the recorded walkthrough](https://accrue-credit.vercel.app/judge)** or open the [repayment planner](https://accrue-credit.vercel.app/planner). The [wallet demo](https://accrue-credit.vercel.app/demo) uses [open v2](https://testnet.bscscan.com/address/0x5ec478c8651697d3655ce57f2a548d8a959c788a).
- **Historical v1** is [archived](web/lib/replay-v1.json). It permitted lenders to read changing debt. Open v2 and the processor pilots keep it merchant-only.
- **Verified underwriting** now caps principal at the lower of the offer limit and the amount supported by projected repayments. With $500 of net receipts, 90 days, a 20% share and an 8% fee, projected collections are $300. The maximum advance is $277.777777 in six-decimal units or $277.77 in whole cents. Falling or diverted sales can still cause default.
- **Release status** — [deployment checklist](docs/RELEASE.md) · [privacy matrix](docs/PRIVACY.md) · [submission drafts](docs/SUBMISSION.md). [Sourcify verification](https://sourcify.dev/server/v2/contract/97/0x5ec478c8651697d3655ce57f2a548d8a959c788a) matches creation and runtime bytecode.

## What the contract computes

1. The browser encrypts a payment. Accrue books the ERC-7984 amount actually received and maintains rolling UTC-day buckets. A mined receipt can contain zero. Always unseal the amount before fulfilling an order.
2. The merchant publishes a threshold proof or requests an encrypted advance. Public terms cover a revenue floor, ratio, cap, fee, lifetime funded wallets, repayment share and term. The contract checks eligibility, liquidity and positive principal under FHE. It verifies public results against stored handles with Zama KMS signatures.
3. Each routed sale services the loan up to the remaining debt. Repayments accumulate in escrow. The lender sees funded principal, public progress bits and the final collection. The merchant sees the running balance. A fresh signed debt check is required for default.
4. VerifiedAccrue checks processor records after transfer. An earlier InvoiceAccrue prototype accepts only preauthorized handles. It has its own ledger. The open demo accepts simulated payments and cannot establish genuine business activity.

## Evidence

| Version | What was demonstrated | Where to check |
|---|---|---|
| Current verified pilot | Encrypted affordability cap deployed. The first-day request was declined. The live two-day cap comparison is pending. | [Deployment](deployments/affordability-bsc-testnet.json) and [first-day test](deployments/affordability-run.json) |
| Original processor pilot | Day one declined. Day two approved $50, routed $54 from $270, settled and collected. Synthetic issuer. Both days precede the affordability upgrade. | [Day one](deployments/verified-run.json) and [day two](deployments/verified-second-day.json) |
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

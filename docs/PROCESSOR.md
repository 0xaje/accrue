# Verified revenue on BNB Smart Chain testnet

Both pilots use synthetic orders and test tokens. A simulated issuer supplies the expected amount. Zama FHE lets the contract compare it with a settled payment without publishing either amount. This tests the encrypted calculation. The issuer remains responsible for the truth of each order. No external payment account is required.

The open v2 ledger stays at its original address. VerifiedAccrue is a separate deployment using the same confidential token interface and v2 loan methods. It creates a VerifiedLedger with its own address and separate issuer and admin. InvoiceAccrue remains an earlier preauthorization experiment. This pilot reconciles payments **after** settlement.

[Live pilot](https://accrue-credit.vercel.app/verified) | [Deployment](../deployments/verified-bsc-testnet.json) | [Synthetic test receipts](../deployments/verified-run.json)

[Upgraded contract](../deployments/affordability-bsc-testnet.json) · [Day-one receipts](../deployments/affordability-run.json). The first $50 request was rejected with $350 of net receipts on a single UTC day. Only the earlier pilot has a published two-day result.

## Repayment affordability

The updated verified contract computes floor(net receipts * term days * repayment basis points / (30 * (10000 + fee basis points))) in six-decimal units. The lower of this value, the revenue ratio limit and the offer cap applies. This adds no public result or new decryption permission. The forecast assumes unchanged sales and full routing. Per-payment truncation and changes in revenue can leave a shortfall. The original two-day test used the [prior contract source](https://github.com/0xaje/accrue/tree/3ede4f16e106ea278d539ce16c51cc4ed2b5d7d1/contracts/contracts). Never combine histories across deployments.

## What qualifies

1. A customer pays a registered merchant. A zero transfer is a receipt and contributes zero. Routed payments can service an existing obligation even without issuer confirmation.
2. The issuer verifies a final, private order and submits the receipt number, payer, merchant, unique opaque reference, expiry and a separately encrypted expected amount. The ledger reads the amount actually transferred from the core. Mismatched or oversized receipts receive zero credit without exposing a comparison bit. The reference and receipt number are consumed. Use a dispute hold for a mistaken confirmation. There is no administrative overwrite.
3. A processed return reduces the sale's remaining eligible amount, capped at zero. This adjusts credit eligibility only. Returning funds to the customer is a separate step outside this ledger. Repayments already credited remain intact.
4. The merchant prepares an assessment for the specific lender. Entries use the original UTC sale day. At most eight current receipts per merchant fit this pilot. Slots become reusable after 30 UTC days. An unverified payment cannot fill a slot. The slot cap, $1 million per-receipt cap, two active days, 40% maximum returns and 80% maximum single-wallet share are demonstration parameters. The lender's own payments are excluded. A default permanently stops further pilot borrowing at that merchant address.
5. The request uses the prepared encrypted basis and current positive payer count. New confirmations, returns, holds, provider changes and midnight invalidate prior assessments. A second transaction keeps encrypted computation under the FHE depth budget. The KMS signs the public decision. No individual rule outcomes are published.
6. Once closed, anyone can initiate a claim payable only to the predetermined lender. The receipt stores the initial delivered amount privately. Residual amounts are aggregated per recipient. A claim flag alone does not prove full delivery.

The inherited revenue views, proofs and auditor snapshots describe gross receipts. They are **not** issuer-confirmed summaries. This pilot has no verified-total publication endpoint. The production v2 simulator cannot certify pilot sales.

## Reproduce without keys

Use Node 24 and the locked dependencies. From contracts run npm ci, npm test, npm run build:ts, npm run lint:ts, node --test scripts/provider.test.mjs and node scripts/deploy-verified.mjs --check. The Hardhat tests use simulated time and mock assets. In web run npm ci, npm run abi, npm test, npm run typecheck and npm run build. Use test/smoke.mjs with Playwright as described in RELEASE.md.

## Deployment and rollback

The following is a historical deployment procedure. Both pilots already exist. Do not redeploy to check evidence.

The dedicated deploy script requires BSC_TESTNET_PRIVATE_KEY in a local secret manager, scoped to the original test deployer, and ACCRUE_PROVIDER_ADDRESS for a distinct test issuer. Run node scripts/deploy-verified.mjs --affordability in contracts on chain 97 only. Keep the pending journal local until the receipt is reconciled. A subsequent invocation resumes the journal and refuses to overwrite a completed record. Retain the constructor arguments, compiler input and deployment receipt.

The /verified console reads NEXT_PUBLIC_VERIFIED_CORE and NEXT_PUBLIC_VERIFIED_LEDGER or the bundled public pilot record when present. Verify both addresses, the provider, administrator, asset and chain before any transaction. Only the open product uses NEXT_PUBLIC_ACCRUE_ADDRESS. Never replace the open address with the pilot. To roll back the frontend, disable the pilot entry, retain a settlement-only client for existing positions, and keep v2 operational. Admin configure(provider,true) freezes confirmations, adjustments and new assessments. Existing repayment and settlement remain available. The admin can also hold a specific merchant.

For the current deployment use the --affordability flag with verified-run.mjs and second-day.mjs. The original deployment and receipt files remain separate. The optional verified-run.mjs exercise uses synthetic data and separate test wallets. It requires ACCRUE_WALLETS_FILE and ACCRUE_EXPECTED_ADDRESS, checks available mock balances and a fresh deployment, and refuses to overwrite evidence. Its one-day test is expected to decline. For an approval, add a second day's genuine testnet receipt to the same merchant, have the test issuer confirm it, then prepare again and request within the offer limit. Never edit timestamps in evidence. A pending transaction requires receipt reconciliation before retry.

## Operations

The simulator uses a pool lock, per-merchant cooldown, receipt reservation and daily request budgets. Shared mode uses UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN. Set SIMULATOR_REQUIRE_SHARED=1 to fail closed if unavailable. The optional SIMULATOR_DAILY_LIMIT and SIMULATOR_GLOBAL_LIMIT control request counts. Without a shared store limits apply per process. Reconcile timeouts from the chain before retrying. A five-minute reservation cannot ensure exactly-once execution after a long RPC outage. Set a separate gas budget on the test signer. Never use real funds.

Before expanding this pilot, test a physical wallet, measure five fresh runs, independently review the asset's all-or-zero advance behavior, verify issuer onboarding and key recovery, bound and reconcile any delayed credit, review unaffiliated wallet assumptions, and replace the eight-record test window with a scalable audited design. Ownership of multiple addresses and provider collusion remain external risks.

# Hackathon scope

The replay and evidence review use BNB Smart Chain testnet receipts and Zama FHE. Verified revenue uses a simulated issuer. External payment testing is outside the submission checklist. The upgraded second-day evidence remains separate from the original pilot.

# Release review · 31 December 2026

The browser checks cover all four homepage roles and the change in projected repayments from $300 to $210 after the sample refund. A local mock wallet returned a $231 draft to Financing. The read-only pilot check validates UTC sale days and the six explicit first-day revocations across both deployments. No second-day transaction was sent for the upgrade.

The wallet-free [guided demo](https://accrue-credit.vercel.app/judge) replays open v2 and finishes with a local calculation. The verified pilots are separate. The live test of open v2 Starter loan #4 used a 5% fee. The merchant verified $5 principal and zero debt. Settlement required one retry. The lender decrypted a $5.25 receipt. [Request](https://testnet.bscscan.com/tx/0x7dbd98c48e0b900fd226410a64669dc2d693b511ef5db760e13ad39e52f6d8b8) · [Settlement](https://testnet.bscscan.com/tx/0xed9cb2bfafab75b05ec0e3fa35a3f8f7e3f866080c881b4ccfa9e1063613e0c7) · [Collection](https://testnet.bscscan.com/tx/0x7a5b4c4b9ee4177caff7d087631643ed30d455dd088ebb1fcb89cdabceb54b94).

The upgraded pilot’s second day is pending. The first-day sale and preflight both fell on UTC day 20818. The earliest next trading day starts on 1 January 2027 at 00:00 UTC. An independent endpoint verified 17 day-one transactions and three revoked operator grants. A one-day rejection cannot establish the affordability cap. The next run must use the upgraded core and the existing private journal. No new deployment is required.

# Frontend simplification

Reduced the public navigation to How it works, Demo and Launch App. The guided demo separates six recorded transactions from a local simulation. Merchant sections cover Overview, Payments and Financing. Lender sections cover Overview, Offers and Loans. The standalone planner, simulator, testnet walkthrough and evidence links remain available. No contracts, deployments or wallet permissions changed.

# Verified financing work

The [updated BSC testnet contracts](../deployments/affordability-bsc-testnet.json) enforce an encrypted repayment cap on the verified path. Open v2 is unchanged. The deployment used the original deployer and a separate test issuer. The [first-day run](../deployments/affordability-run.json) funded $250 in test liquidity, matched two receipts, recorded a return, checked access, rejected the one-day request and revoked permissions. This run alone cannot isolate the new cap.

From contracts, use the existing test wallet file in ACCRUE_WALLETS_FILE and set ACCRUE_EXPECTED_ADDRESS to 0xc9d45b190968e04264bcb7c3036a8998201818bd. Run `node scripts/second-day.mjs --affordability` read-only, then `node scripts/second-day.mjs --execute --affordability` only after the next UTC day. It checks a $250 denial against $400 net with a $222.22 whole-cent limit. Resume with the same command after the on-chain cooldown to verify a $50 advance and $54 collection. Keep the separate local affordability journal. Publish only after reconciliation.

The original pilot completed its [two-day cycle](../deployments/verified-second-day.json) on 31 December 2026. Do not repeat it. For the affordability run, keep the ignored private-orders journal on the same machine until reconciliation. A pending hash is checked again on resume and never automatically rebroadcast. An expired or revoked grant can be renewed up to twice before payment signing. A recorded payment hash prevents another grant for that payment. Inspect an abandoned lock, exhausted grant retries, reverted transaction or uncertain hash against chain state before recovery. Never delete the journal to start over. Publish only the completed affordability-second-day.json after independent receipt checks, operator revocation, lender receipt decryption and reconciliation of all three wallet deltas.

The Public pilot checks workflow runs twice daily at 03:23 and 15:23 UTC. It reads the two pilot deployments, 47 historical receipts and the live verified, sandbox and judge pages without a signer. Run `node scripts/check-pilot.mjs` from contracts to reproduce. Provider rotation or retiring an evidence page requires an intentional update to this check. Keep second-day evidence separate from the original run.

Added VerifiedAccrue, VerifiedLedger, a separate test-mode provider adapter, sandbox, stress forecast, deployment tooling and isolated console. The original deployment and replay remain v2. See [pilot operations](PROCESSOR.md) and [field protocol](FIELD-TRIAL.md). Independent review, field observations and physical device tests remain open for production readiness.

The [pilot deployment](../deployments/verified-bsc-testnet.json) used the original deployer on chain 97. In the [synthetic run](../deployments/verified-run.json), two receipts totaling $500 less a $150 return left $350 eligible before applying the trading-day rule. The merchant could read the adjusted sale and the lender could not. The $50 request was declined with zero principal because sales covered one UTC day. The following day a $50 sale brought net receipts to $400. A $50 advance was repaid by routing $54 from $270 in sales. Wallet changes were +$316 merchant, +$54 lender and -$320 payer.

# V2 progress · 30 December 2026

Deployed v2 on BSC testnet using the original deployer. Sourcify matched creation and runtime bytecode. A second RPC confirmed the deployment and 33 successful transactions in the [run](../deployments/bsc-testnet-e2e.json). Loan #1 was rejected. Two sales repaid loan #2 in full, the lender collected $432 in mock tokens and four wallet deltas matched. The lender could read funded principal and could not decrypt changing debt. Starter capital was seeded with $300 in mock tokens. The v2 replay uses this run. The invoice pilot remains local. See RELEASE.md for wallet UI and field checks.

## Archived v1 progress

# Progress

## Done and verified
- `contracts/Accrue.sol`: payments, rolling 30-day revenue, auditors, offers, encrypted underwriting, KMS-verified decisions, auto-repayment split, escrow, milestones, settlement, default, claim, revenue proofs (selective disclosure), and on-chain payment records and activity index. 19,160 bytes deployed.
- 34 contract tests pass on the Zama FHEVM mock (lifecycle, attacks, revenue proofs, payment records, rule 4 accounting, and the expiring-sales access fix in `docs/DECISIONS.md` D19).
- Deployed to BSC testnet at `0x2594222d35d2a6366f82df6d0d421976e0b745f0` by the dedicated deployment wallet `0xa1F8752F6E3d8589eCdf1D726F5f661b4B3db842` (block 149176148), using Zama's cUSDCMock. The deployed code matches the build except the constructor settings, which were read back from the chain.
- Full lifecycle run with the real Zama relayer and KMS: 52 steps, 31 transactions, exit 0 (`deployments/bsc-testnet-e2e.json`). Every wallet's confidential balance was unsealed at the start and the end; the changes match exactly (merchant +$1,468, lender +$432, customer A +$700, customer B +$800). Payment records #1 ($300) and #2 ($200) were read back from the contract.
- Gas measured per function from those transactions: `docs/GAS.md`.
- Web app: landing, guided demo, merchant desk (payment history, statement, receipts, revenue proofs, QR counter card, cash-out), checkout, lender desk, auditor view, public view with live lenses, proof pages, attack lab, planner, evidence, activity log. “Who can see this” under every sealed value. History, statements, receipts and the public feed read the contract's own records, so they do not depend on how long an RPC keeps event logs.

## Browser click-through on BSC testnet (18 Dec 2026)
Local dev server, test wallets, every value read back by unsealing through the Zama KMS:
- Ada's Bakery (from the testnet run): “Unseal all” shows $1,000 + $200 + $300 = $1,500.00. The statement totals $1,500.00 with three transaction links. Receipts open both by payment number (`/receipt/0x850c…-1`) and by transaction hash; both unseal to $300.00. An unknown hash says no payment matches.
- Public feed: the full history back to “Ada's Bakery registered”, including both revenue proofs (≥ $400 yes, ≥ $5,000 no).
- New merchant “Tunde's Tailoring” (demo-merchant wallet, never used before): got $100 test dollars and allowed Accrue from the guided demo, registered, two simulated customers paid $10.90 and $18.35, revenue unsealed $29.25.
- Revenue proof #3 (≥ $20) verified “yes”; the public proof page shows it.
- Lender published offer #2 “Starter capital” (1×, cap $100, 20 %, 5 % fee, ≥ $10, 2 customers) and funded $60; liquidity unsealed $60.00.
- Advance #3: requested $20 from offer #2, decision revealed, received $20.00, owes $21.00.
- A $50.46 sale moved $10.09 to escrow; still owed $10.91.
- Repay early with $11 entered: capped at what was owed. Still owed $0.00, escrow exactly $21.00.
- “Prove it's repaid”: advance #3 marked Repaid.
- Lender claim: confidential balance $1,049.00 ($1,088 after the run − $60 funded + $21 claimed). After the claim the merchant can still open the escrow ($0.00).
- Auditor: reads Ada's Bakery revenue ($1,500.00) where granted; Tunde's Tailoring is refused by the Zama access list.
- Attack lab as a stranger, all six blocked: (1) unsealing a competitor's revenue is refused; (2) replaying a real payment is rejected; (3) self-payment and (4) an advance from an unregistered wallet are refused; (5) a forged “approved” for advance #3 is rejected by Zama's on-chain verifier; (6) unsealing a repayment escrow is refused.
- Cash-out: Ada's Bakery cashed out $5. Confidential balance $4,569.98 → $4,564.98; public test USDC $5.00 → $10.00, both read back from the chain after a reload.
- Phone screen (375 px): all 13 pages fit without sideways scrolling.
- Fixed in this pass: the public feed now lists revenue proofs and their answers; the guided demo said “3 of 2 customers” once a merchant passed the minimum.

## Live deployment
- Web app live at https://accrue-credit.vercel.app (Vercel Hobby, built from `web/`). The test-wallet route answers 404 there, so no test keys are deployed; the simulator key is a Vercel secret.
- Live simulator check: a simulated customer paid Tunde's Tailoring from the live site (transaction `0x3500c4f91e4468d6a43dd69086178ee526746d6c9f78d224ab09059a9bd39f9d`, block 149194276). The contract's payment record #4 points to that block; the live receipt page and public feed show it.

- Contract source verified on BscScan (Solidity standard JSON input, 0.8.27, optimizer 1 run, via-IR, Cancun, MIT). The compiler input was checked first: its creation code plus the four constructor arguments equals the deployment transaction byte for byte.

## Full review (18 Dec 2026)
- Contract read line by line: access grants, KMS-checked reveals and transfer-returned amounts are all in place; every one of its 20 actions is reachable from the app. No contract change was needed.
- Fixed in the app: unsealed figures now also reset when the wallet changes network (rule 7); the payment list unseals and totals exactly the rows it shows and says when older payments are only in the statement; the merchant's loan card tells them to prove repayment before the term ends, and the lender's card says to mark defaults only for unpaid advances (`docs/DECISIONS.md` D20).
- Documented: the lender's lower bound on revenue (`docs/PRIVACY.md`), the default gap (`docs/SECURITY.md`). SPEC now lists every built feature.
- Checked in the browser: Tunde's four payments unseal to $135.97 in total; advance #4 ($5 from offer #2) showed the new reminder with the term end (18 Mar 2027); repay early with $6 entered was capped at $5.25; proven repaid; lender claimed $5.25 (balance $1,049.00 → $1,054.25).

## Still to check
- Re-open payment history, statement, receipts and the public feed more than 7 hours after the run, to show the history survives RPC log pruning.

## Next (owner decisions)
1. Record the video and post the X thread.
2. Submit to the hackathon.

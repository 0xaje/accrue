# V2 scope

See README.md, PRIVACY.md, DECISIONS.md and RELEASE.md for v2 behavior, permissions and release criteria. The specification below describes the original version. In particular v2 removes lender access to the request and changing debt, verifies debt before default, uses private positive-wallet counts and issues one snapshot per auditor grant.

## Historical v1 specification

# Accrue — product and build spec

## One line

**Get paid privately. Borrow against your sales without showing your books.**

## The problem

Small businesses that sell online or through payment links need working capital for stock, rent and payroll. Revenue-based financing (an advance repaid as a share of future sales) fits them well, but today it needs the business to hand a lender full access to its bank or payment account. On a public blockchain it is worse: every sale is visible to competitors, customers and the lender forever.

So a merchant who wants on-chain credit must choose between privacy and capital.

## The answer

Accrue is a confidential payment and credit rail on BNB Chain, built with Zama's FHEVM:

1. **Get paid.** Customers pay the merchant in a confidential stablecoin (ERC-7984 cUSDCMock). Amounts are encrypted end to end.
2. **Build a private track record.** Accrue keeps an encrypted 30-day rolling revenue figure. The data is authentic by construction: it is the payments themselves, not a self-reported number.
3. **Borrow.** Lenders post open offers (advance ratio, repayment share, fee, thresholds). The merchant asks for an encrypted amount; FHE decides eligibility and the limit. The world sees one bit: approved or not.
4. **Repay automatically.** Each later sale is split under encryption: a share goes to repayment until the advance and fee are covered, the rest to the merchant. No collections, no missed payments.
5. **Prove it.** Settlement and progress are published as KMS-signed single bits. The merchant can open their books to an auditor of their choice, and can prove “my 30-day revenue is at least $X” to anyone (a landlord, a supplier) without showing the figure.

## Users and jobs

| User | Job | Accrue screen |
|---|---|---|
| Merchant | Accept payments without exposing revenue; get an advance fast; prove income | Guided demo, merchant desk, checkout link and QR card, advance request, revenue proofs, statement, receipts, cash-out |
| Customer | Pay simply; keep a receipt | Checkout page, receipt page |
| Lender | Deploy capital to real, verified businesses without seeing private data | Lender desk: offers, liquidity, loans, milestones, claim |
| Auditor | Verify revenue with consent | Auditor view |
| Public / judge | See what an observer sees and check the evidence | Public view, proof pages, Attack lab, Evidence page |

## Features (all real, all on BSC testnet)

| Feature | Contract | App |
|---|---|---|
| Test dollars and permission | token `setOperator`; USDCMock `mint` + Zama shield | Wallet card (guided demo step 1) |
| Cash-out | Zama unshield (burn, then KMS-verified release) | Wallet card |
| Merchant registration | `registerMerchant` | Merchant desk, guided demo |
| Encrypted payment | `pay` | Checkout link, QR counter card, customer simulator |
| Payment records (history kept on-chain) | `payment`, `paymentsOf` | Payment history, monthly statement (print/PDF, CSV), receipts |
| Activity index | `activityCount`, `activityBlocks` | Public feed, Attack lab |
| Rolling 30-day and lifetime revenue | `_bookRevenue`, `_advance`, `refreshRevenue` | Merchant desk (decrypt on click) |
| Auditor grant / revoke | `grantAuditor`, `revokeAuditor` | Merchant desk, auditor view |
| Lender offers | `createOffer`, `fundOffer`, `withdrawLiquidity`, `setOfferActive` | Lender desk |
| Encrypted advance with FHE underwriting | `requestAdvance` | Advance flow |
| Public decision bit with KMS proof | `revealDecision` | Advance flow, public view |
| Automatic repayment split | inside `pay` | Loan card: still owed and escrow (merchant), progress bits (lender) |
| Early repayment | `repayEarly` | Merchant desk |
| Settlement with KMS proof | `requestSettlement`, `finalizeSettlement` | Loan card (“Prove it’s repaid”) |
| Progress milestones (25/50/75 %) | `requestMilestone`, `revealMilestone` | Lender desk |
| Default after term | `markDefault` | Lender desk |
| Lender claim | `claimRepayments` | Lender desk |
| Revenue proofs (selective disclosure) | `proveRevenueAtLeast`, `revealProof` | Merchant desk, public proof page |
| Revenue refresh | `refreshRevenue` | Merchant desk |
| Four lenses | reads + ACL | Live lenses on the public view: Merchant, Lender, Auditor, Public |
| Evidence | the testnet run log | Evidence page |
| Activity log | none (kept in the browser) | “Your activity” panel |
| Attack lab | real calls that are refused | Attack lab page |
| What-if simulator | none (client-side maths, labelled "simulation") | Advance planner |
| Customer simulator | a server wallet that sends real encrypted payments | Vercel API route |

## Architecture

```
Browser (Next.js, wagmi, @zama-fhe/react-sdk)
  ├─ encrypts inputs in the browser (WASM), sends txs from the user's wallet
  ├─ decrypts with an EIP-712 permit via Zama relayer → KMS
  └─ calls /api/simulate for demo customer payments
Vercel serverless (Node, @zama-fhe/sdk/node)
  └─ simulator wallet: encrypts and pays a merchant (rate limited, testnet only)
BNB Smart Chain testnet (97)
  ├─ Accrue.sol (this repo)
  ├─ cUSDCMock ERC-7984 wrapper (Zama) ← USDCMock ERC-20 (public test faucet)
  └─ Zama FHEVM host contracts (ACL, executor, KMS verifier)
```

## Contract invariants (tested)

1. Revenue only ever increases by amounts that actually moved through the token.
2. Only the merchant and their current auditors receive ACL access to new revenue handles.
3. A rejected advance moves an encrypted zero and leaves liquidity unchanged.
4. A merchant has at most one open loan.
5. Repayment per sale is `min(sale × repayBps, owed)`; owed never underflows.
6. Repaid status requires a KMS-signed proof that `owed == 0`.
7. The lender can claim exactly once, only after repaid or defaulted.
8. Reveal functions accept only the stored handle and only valid KMS signatures.
9. Every new or replaced encrypted value is usable by the contract and readable by its intended readers, including after the revenue window moves.
10. Every payment leaves one record whose amount handle is readable only by the merchant and that payer.

## Out of scope for the hackathon

Mainnet, real money, KYC, interest compounding, multiple concurrent loans, payer reputation, secondary markets for loans. The path to production is in `docs/MAINNET.md`; known gaps are in `docs/SECURITY.md` and `docs/PRIVACY.md`.

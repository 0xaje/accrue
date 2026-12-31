# Verified revenue pilot on BNB Smart Chain testnet

The simulated issuer knows the test order and expected amount. Zama FHE keeps the amounts encrypted during comparison. It submits a separate encrypted expectation against an actual payment. The registry receives temporary permission to compare that receipt. Only the merchant receives access to matched amounts and net values after corrections. The public sees opaque references, wallet addresses, the sequence and timing of adjustments, the requested assessment lender and administrative holds. Do not publish personal identifiers.

The ledger computes net revenue, distinct positive payers, active days, return ratio and payer concentration privately. The core receives a transient assessment. Observers can infer information from public outcomes and small cohorts. The loan's original transfer receipt is lender-readable. Unsent amounts go to the recipient's aggregate credit. A retry cannot establish which original credit a particular token came from.

The sandbox uses sample data. View switching is illustrative. The v2 planner may pass an amount through same-tab session storage scoped to the wallet, contract and offer. Do not enter personal or commercial records into the demo.

# Accrue v2 confidentiality

The deployment in the archived replay uses v1 permissions. This document describes the v2 contracts.

| Information | Intended access |
|---|---|
| Actual payment | Merchant and submitting wallet |
| Rolling and lifetime accumulators | Merchant |
| Dated 30-day snapshot | Merchant and addresses explicitly granted that snapshot |
| Unique wallets with positive transfers | Private contract computation. Eligibility may disclose a lower bound. |
| Request, including a rejected amount | Merchant |
| Funded principal | Merchant and lender |
| Changing debt and escrow | Merchant |
| Unlent liquidity | Offer owner |
| Outstanding delivery credit | Recipient |
| Approval, milestone, payoff and threshold results | Publicly decryptable when requested. The contract accepts a result only with valid KMS signatures. |
| Wallets, timing, payment index, first submission, offer terms, loan state, proof audience and purpose | Public |
| Invoice pilot references, provider and authorization records | Public. Only use opaque, non-personal identifiers. |

## What the permissions mean

The lender can calculate the initial obligation from principal and the public fee. It cannot directly unseal later debt values. Milestones, collection, approval and event timing still narrow possible values. V1 shared a mutable balance that could expose individual payments by subtraction. Escrow alone did not solve this.

A grant makes a dedicated encrypted copy of the rolling total. Equal computations can share a handle, so v2 checks that the copy is distinct from both live totals. Removal clears the directory entry. Access to values already granted is permanent. Multiple snapshots reveal differences. Auditors should only receive the minimum necessary. Public yes/no proofs are also permanent and repeated thresholds narrow the range.

The matrix is by role. A customer who is also the merchant’s auditor can access both sets of permitted data. A tab change never changes real permissions. The SDK asks the connected account to grant a permit on explicit unseal. Browser statements and exports contain private data after the user opens them. Secure exported files separately.

## Evidence boundary

The mock verifies application behavior, not production confidentiality. Re-run the BSC script after deployment, verify specific entitlement errors, check a successful merchant read in the same session and archive both positive and negative results. Never use private business data for public demo evidence.

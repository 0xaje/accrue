# Accrue confidentiality design

Zama asked every entrant to "explain what stays encrypted and who can decrypt it". This document answers that for every value Accrue stores or emits.

## Who is who

| Role | Who they are in real life |
|---|---|
| **Merchant** | A small business (a bakery, a shop, a freelancer) that is paid through Accrue and wants working capital |
| **Customer** | Anyone who pays the merchant in the confidential stablecoin |
| **Lender** | Someone who posts an advance offer and funds it |
| **Auditor** | An accountant, tax adviser or grant officer the merchant chooses to let in |
| **Public** | Everyone else, including other merchants, competitors and chain analysts |

## What is encrypted, and who can decrypt it

| Value | Type | Merchant | Lender | Auditor | Customer | Public |
|---|---|:-:|:-:|:-:|:-:|:-:|
| Each payment amount | `euint64` | ✅ | ❌ | ❌ | ✅ (own payments) | ❌ |
| 30-day rolling revenue | `euint64` | ✅ | ❌ | ✅ if granted | ❌ | ❌ |
| Lifetime revenue | `euint64` | ✅ | ❌ | ✅ if granted | ❌ | ❌ |
| Requested advance | `euint64` | ✅ | ✅ | ❌ | ❌ | ❌ |
| Principal disbursed | `euint64` | ✅ | ✅ | ❌ | ❌ | ❌ |
| Amount still owed | `euint64` | ✅ | ✅ | ❌ | ❌ | ❌ |
| Repayment escrow (per-sale repayments) | `euint64` | ✅ | ❌ until claimed | ❌ | ❌ | ❌ |
| Offer liquidity | `euint64` | ❌ | ✅ | ❌ | ❌ | ❌ |
| Token balances (cUSDCMock) | `euint64` | own | own | ❌ | own | ❌ |
| Revenue proof answer (“30-day revenue ≥ X”) | `ebool` | public bit | public bit | public bit | public bit | ✅ one bit, after KMS-verified reveal |

Access is enforced by Zama's ACL contract on BSC testnet (`0x9Adac873Ae2f737AF011f0778305Cff0B220ac36`). Decryption goes through Zama's KMS and needs a permit (an EIP-712 signature) from an address on the ACL. The contract never holds a plaintext amount.

## What is deliberately public

| Value | Why it is public |
|---|---|
| Addresses of merchant, payers, lender | The chain is public. Accrue hides amounts, not identities. |
| Timing of every transaction | Same. |
| Number of distinct payers, number of payments | An anti-wash-trading rule a lender can check without seeing any amount. |
| Payment records: payer, time, block, first-time flag | Kept in the contract so history survives RPC log pruning. The same facts were already public in each payment's transaction. The amount in each record is the same sealed handle: only the merchant and that payer can decrypt it. |
| Activity blocks | The block numbers in which Accrue changed state, so the public feed can be rebuilt. Transactions are public anyway. |
| Offer terms (advance ratio, repayment share, fee, thresholds) | Lenders compete in the open; merchants compare offers. |
| Loan status (Pending, Active, Rejected, Repaid, Defaulted) | Needed for settlement and for the lender's legal claim. |
| Revenue proofs: threshold, purpose, requester, date | The merchant chose to publish them; the yes/no is only meaningful next to the threshold. |
| **One bit per decision** | Approved or not, repaid or not, at least 25/50/75 % repaid or not, revenue at least X or not. Each is published through Zama public decryption and accepted on-chain only with valid KMS signatures (`FHE.checkSignatures`). |

## Why the lender does not see revenue

The lender needs to know that the merchant qualifies, not how much the merchant earns. Accrue checks, under encryption:

```
approved = rolling ≥ minRevenue
         ∧ requested ≤ min(rolling × advanceBps / 10 000, maxAdvance)
         ∧ requested ≤ liquidity
         ∧ requested > 0
principal = approved ? requested : 0
```

Only `approved` is published. If it is false, an encrypted zero moves and nothing else changes.

## Why per-sale repayments go to escrow

If the lender received 20 % of every sale directly, they could decrypt each repayment and multiply by five, which reconstructs the merchant's revenue sale by sale. Accrue therefore holds repayments in an escrow only the merchant can decrypt. The lender collects the escrow once, when the loan is repaid or defaulted, and tracks progress only through the public milestone bits.

## Known limits (honest list)

1. **Metadata.** Addresses, timing and payer counts are public. A watcher can see that a merchant is busy, but not how much they earn.
2. **One-bit leakage by repeated asking.** A merchant can learn their own limit by asking repeatedly; a lender cannot, because only the merchant can request. A per-merchant cooldown (10 minutes on testnet, meant to be days in production) and the public rejection record make probing visible and slow.
3. **Wash trading.** A merchant could pay themselves from other wallets to inflate revenue. Accrue blocks self-payment and lender payments, requires a minimum number of distinct payers, and books only amounts that actually moved (an unaffordable payment books an encrypted zero). Wash trading still costs real money that the borrower must then repay with a share of. Production would add payer reputation and KYC'd payers.
4. **ACL grants are permanent per value.** Revoking an auditor stops access to every revenue figure computed after the revocation, not to figures already shared.
5. **Division limits.** FHE division and `mulDiv` work on `euint64` with a plaintext divisor. All Accrue ratios are public basis points, so this fits.
6. **Many proofs narrow the range.** Each revenue proof publishes one bit. A merchant who publishes many thresholds lets anyone narrow down their revenue. Only the merchant can create proofs about themselves, so this is always their choice; the desk lists every proof they issued.
7. **The lender learns a lower bound on revenue.** The lender can decrypt the amount requested and the amount advanced on its own offers. An approved advance of X under a 1× offer tells the lender that 30-day revenue was at least X when it was approved. Lending needs the lender to know what it lent; the revenue figure itself, every sale and every repayment stay sealed.
8. **Regulation.** Lending is regulated almost everywhere. Accrue on testnet is a technology demonstration; production would run through licensed lenders.

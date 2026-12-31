# Release evidence and limits

The homepage fixes the example at the two sales in Ada’s replay, so a snapshot grant never appears to reveal future payments. The planner distinguishes the offer limit from projected repayment by maturity. Returning from the standalone planner opens Financing. Only the request form consumes the draft so the embedded estimate cannot clear it first.

Keep the open loan replay, the two-day historical pilot and the upgraded pilot distinct. The verified page links each upgraded day-one receipt using only public action names and hashes generated from the recorded run. The public check compares both first-day runs and the original second day with chain 97. Only claim a successful collection after reconciling the encrypted receipt and wallet changes.

The simulator rejects malformed payment counts before reading wallet configuration, checks the gas top-up receipt and reads the payment count again before submitting. This reduces stale requests during encryption. It cannot serialize independent onchain checkouts. The simulator produces test payments only.

# Navigation and demo

Keep the existing URLs. The public Demo link leads to the wallet-free replay at `/judge`. The last step uses the same local calculator as `/sandbox` and explains why the verified repayment rule differs from the recorded open v2 loan. The wallet walkthrough stays at `/demo`. Launch App leads to the business and lender choices on the homepage. Place technical checks in the footer and role-specific tools in their dashboards. Keep dashboard panels mounted to preserve unfinished forms.

# Verified financing pilot

- Preserve the v2 deployment and its ABI. The original compiler source is pinned at 821752f. The new internal extension hooks only apply to future builds.
- Require an independently signed settlement confirmation matched to actual movement. A capped adjustment changes future eligibility only. The issuer and admin roles are separate.
- Prepare the private policy assessment separately from disbursement to stay within the FHE transaction depth limit. Invalidate it on ledger revision, administrative change or UTC day rollover.
- Permit any account to initiate a closed pilot claim exclusively to the fixed lender. Keep v2 lender-only. Keep delivery evidence private and separate from claim status.
- Use a separate simulated network for the pilot tests. Cumulative time travel in one network exceeded the local SDK permit lifetime.

# V2 decisions · 30 December 2026

- Keep debt and requests merchant-only. Principal remains available to the financing party. The updated balance would otherwise disclose individual repayment amounts.
- Count positive funded wallets once under encryption. Preserve lifetime submitters as public metadata. Keep processor-authorized invoices in a separate pilot with an immutable provider.
- Resolve maturity with the signed, current zero-debt comparison. Every mutation clears the stored comparison. Use one floor on the remaining fraction for exact milestone tests.
- Give auditors a separate rolling snapshot. The mock reproduced handle aliasing when accumulated values had identical inputs. The dedicated output prevents sharing the lifetime accumulator.
- Carry undelivered merchant proceeds and residual claims as encrypted recipient credits. Settlement is final even when a delivery retry remains.
- Preserve v1 evidence and prevent writes to v1 through this client. Reuse the original funded testnet signer to deploy a separate v2 contract. Pin the runner to an explicit deployment address and publish only balance changes for this run.

## Historical v1 decisions · superseded where they conflict with v2

# Decision log

Newest last. Each entry: what we chose, what we rejected, why.

## D1 — Zama track, product "Accrue"
Chose confidential revenue-based credit. The Zama gallery is crowded with payroll, sealed bids, prediction markets and agent spending caps; no entry offers credit underwritten from encrypted, authentic revenue. Lending is also the use case where FHE adds the most: a lender must compute on data it must not see.

## D2 — Hardhat 3 with Zama's official template, not Foundry
Foundry is not installed and Zama's Hardhat plugin ships an FHE mock with encrypt/decrypt and public-decryption-with-signatures helpers. That lets us test access control and KMS reveals locally before spending testnet gas.

## D3 — Use Zama's official cUSDCMock, not our own token
The registry (`zama-ai/protocol-registry`, key `BNB_CONFIDENTIAL_USDC_MOCK`) lists `0xbD875FBC6048461f703691793049Da082CeF9e78` as the confidential wrapper of USDCMock on BSC testnet. Using it proves Accrue composes with the real ecosystem token, and the Zama SDK's `shield` flow works on it unchanged. A mintable mock is used only in local tests.

## D4 — One contract, not four
Receiver, revenue book, credit line and splitter share state on every payment. Splitting them would multiply cross-contract ACL grants (`allowTransient`) and HCU cost for no security gain. The contract is 19,160 bytes (limit 24,576) with `viaIR` and the optimizer at 1 run.

## D5 — Rolling window as 30 daily buckets, expired with a pairwise sum
Subtracting expired days one by one chains up to 30 dependent FHE subtractions, close to the 5M HCU depth limit per transaction. Summing them pairwise first keeps the depth at log2(days) + 1.

## D6 — Per-sale repayments go to escrow, not straight to the lender
Direct per-sale transfers would let the lender decrypt each repayment and reconstruct revenue (repayment ÷ 20 %). Escrow is merchant-readable only; the lender claims once at settlement and sees progress only as 25/50/75 % bits.

## D7 — Decisions published as single KMS-signed bits
`FHE.makePubliclyDecryptable` on an `ebool`, then `FHE.checkSignatures` on the stored handle only, with a status change so each reveal runs once. Anyone can submit the reveal, so the app does not depend on a trusted keeper.

## D8 — Failed checks move an encrypted zero, never revert
Reverting on an encrypted condition is impossible, and a revert would leak the outcome before the reveal anyway. `FHE.select` picks the requested amount or zero.

## D9 — Anti-abuse rules are public and cheap
Distinct-payer minimum, no self-payment, lender cannot pay an active borrower, one open loan, application cooldown. They cost nothing under FHE and are easy for a judge to read.

## D10 — Hosting at zero cost
Next.js on Vercel Hobby; the customer simulator is a Vercel serverless function using `@zama-fhe/sdk/node`. The relayer for BSC testnet needs no API key (SDK v3.9.2 network presets: "leave unset on the shared Zama testnet relayer"). Public RPCs: publicnode first, BNB Chain's own endpoints as backups (D16).

## D11 — Secrets
Test wallet keys live only in `wallets/testnet-wallets.json` (git-ignored) or Vercel env vars. Scripts read them into a child process environment and never print them. The Hardhat network reads keys with `configVariable`, so the encrypted Hardhat keystore also works.

## D12 — Application cooldown 10 minutes on testnet
Long enough to make limit-probing visible, short enough to demo. Production would use days.

## D13 — Revenue proofs (selective disclosure)
Merchants need to prove income to people other than lenders: landlords, suppliers, grant officers. `proveRevenueAtLeast` compares the encrypted 30-day revenue with a public threshold and makes only the `ebool` publicly decryptable; `revealProof` accepts it with KMS signatures. Only the merchant may create a proof about themselves, so nobody can probe someone else's revenue.

## D14 — Three simulated customers instead of one
Offers require a minimum number of distinct payers. With one simulator wallet a new merchant could never reach two customers alone, so the guided demo would stall. The simulator now has three server wallets (one secret, two derived from it) that take turns by the merchant's payment count. It keeps the Zama SDK and known balances in memory while the server is warm: a repeat payment went from 44 s to 11 s; a wallet's first payment (gas, dollars, permission) takes 27 to 41 s, under Vercel's 60 s limit.

## D15 — Statements are built in the browser
Statements and receipts are assembled client-side from the payment records the contract keeps (D17) and decrypted for the merchant only. No server ever sees a plaintext amount, and nothing is stored.

## D16 — Fees and RPCs on free BSC testnet infrastructure
Found during the browser click-through:
- **Zero gas quotes.** The public RPC sometimes quotes 0 for the priority fee. A transaction priced at 0 is never mined and blocks every later one from that wallet. The app, the API routes and the testnet script now floor the priority fee at 0.1 gwei (the price BSC testnet pays), and every receipt wait has a timeout with a plain message instead of hanging.
- **One RPC was a single point of failure.** Ordinary reads and sends now fall back from publicnode to BNB Chain's own endpoints (`bsc-testnet-dataseed.bnbchain.org`, `data-seed-prebsc-1-s1`).
- **Event logs are short-lived on free RPCs.** BSC testnet makes a block about every 0.45 s. publicnode answers `eth_getLogs` for at most 10,000 blocks per call and prunes logs after about 55,000 blocks (about 7 hours); drpc allows 100 blocks; BNB Chain's endpoints and zan refuse log queries. BNB Chain's endpoint does keep old receipts and `eth_getBlockReceipts` (checked back more than a year). This led to D17.

## D17 — History is kept in the contract
Because free RPCs forget event logs within hours (D16), history could not be rebuilt from logs. The contract now stores one record per payment (payer, time, block, first-time flag and the sealed amount handle) and the list of blocks in which it changed state. The app reads payment history, statements and receipts with plain contract reads, and the public feed and transaction links from those blocks' receipts on BNB Chain's endpoint. No feature scans logs any more. Measured cost: `pay` averages 1,307,872 gas on BSC testnet, about 6 % more than without records (1,233,646); see `docs/GAS.md`. Who can decrypt an amount does not change.

## D18 — One dedicated deployment wallet
The contract is deployed by a wallet that does nothing else (`0xa1F8…b842`). It is never offered to the browser's test-wallet roles, and the deploy script refuses any other wallet unless `ACCRUE_DEPLOYER` is set for someone deploying their own copy. Test merchants use their own wallets (`merchant`, `demo-merchant`), so roles never mix. The deploy script uses a 0.1 gwei fee floor, records the deployment transaction and block from the receipt, and reads the settings back before writing `deployments/bsc-testnet.json`.

## D19 — A missing ACL grant found in review, fixed and tested
`requestAdvance` rolled the revenue window forward without granting the contract access to the new rolling-revenue handle. When an old sale expired on the day of a request, every later payment to that merchant reverted and the merchant could not unseal their revenue. Fixed by granting access right after the window moves (project rule 3). The test “a 30-day-old sale drops out” reproduces it: it fails without the fix and passes with it. The same review made every amount follow what a transfer actually returned (project rule 4) and let the merchant read their escrow after the lender's claim.

## D20 — Defaults stay lender-triggered; the merchant is told to prove repayment first
A full review found that after the term a lender can mark an advance defaulted even when it was fully repaid but never proven repaid, because the contract cannot read the encrypted amount owed without a KMS-proven settlement. Fixing this in the contract (a fresh settlement check before any default) means a redeploy and a new evidence run. For the hackathon build we kept the contract and instead: the merchant's loan card shows the term end and asks them to press “Prove it’s repaid” once they owe $0; the lender's card says to mark defaults only for unpaid advances; `docs/SECURITY.md` lists the gap. The lender gains nothing from a wrong default (the escrow is the same), only the merchant's record suffers.

## Hackathon evidence

Keep the optional provider adapter and its instructions together under contracts/scripts. Use synthetic orders to demonstrate encrypted matching, eligibility and repayment on BNB Smart Chain testnet. A matching amount cannot establish commercial authenticity.

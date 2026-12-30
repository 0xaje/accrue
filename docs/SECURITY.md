# V2 safety and test boundaries

Testnet software with mock assets. No independent audit. See PRIVACY.md for the complete role model.

| Invariant | Local coverage |
|---|---|
| A mined payment may have moved zero | Contract records the returned amount. The web receipt reports a zero result explicitly. |
| Only funded wallets improve eligibility | Repeated, zero and later funded transfers are tested. |
| Lenders have no direct changing debt access | The suite checks requests, successive debt handles, escrow, principal and settlement. |
| Paid borrowers cannot be marked defaulted | The suite exercises missing, stale and contradictory proofs and a valid unpaid maturity. |
| Auditors get one rolling snapshot | The suite checks permissions on live totals and later sales. |
| A failed delivery is recoverable | A mock short transfer tests recipient-only recovery and a second retry. |
| Invoice references cannot be reused | The pilot checks provider authorization, payer binding, replay and independent ledgers. |

Residual risks include public metadata, repeated comparison inference, legitimate access across several roles, sales diverted elsewhere, provider trust, simulator budget, RPC availability and KMS latency. Read the release checklist before any new testnet demo. No production financial use.

## Historical v1 assessment · superseded for v2

# Security

What Accrue defends against, how, and which test proves it. Every row below has a test in `contracts/test/Accrue.ts` (34 tests, all passing) unless it says otherwise. This is a hackathon build on testnet: it has **not** had an independent audit.

## Threats and defences

| # | Threat | Defence | Proof |
|---|---|---|---|
| 1 | A stranger reads a merchant's revenue | Revenue is `euint64`; the Zama ACL lists only the merchant and the auditors they grant | test “a stranger cannot decrypt the merchant revenue”; live refusal on BSC testnet in `deployments/bsc-testnet-e2e.json` |
| 2 | A lender rebuilds sales from per-sale repayments | Each sale's repayment goes to an escrow only the merchant can decrypt; the lender gets the total once, at claim | test “the lender cannot see per-sale repayments”; live refusal on testnet |
| 3 | Someone replays another user's encrypted input | Inputs are bound to the sender by the ZK proof (`FHE.fromExternal`) | test “an encrypted input cannot be replayed by someone other than its owner”; Attack lab replays real calldata |
| 4 | A forged reveal (claiming “approved”, “repaid”, “revenue ≥ X” when false) | Every public bit is accepted only with valid Zama KMS signatures (`FHE.checkSignatures`) over the stored handle | tests “rejects a forged decision reveal”, “rejects a forged answer and a second reveal” |
| 5 | Paying more than you hold to fake revenue | Accrue books only the amount the ERC-7984 transfer actually moved; an unaffordable payment books an encrypted zero | test “a payment the payer cannot afford books an encrypted zero” |
| 6 | Self-payment or lender-pays-borrower wash trading | Both rejected on-chain; offers require a minimum number of distinct payers | tests “rejects self-payment…”, “the lender cannot pay the borrower…”, “requires the minimum number of distinct payers” |
| 7 | Borrowing over the limit or over the lender's funds | Limit, revenue floor and liquidity are checked under FHE; a failed check sends an encrypted zero (no revert, so nothing leaks) | tests “over-limit request…”, “below the revenue threshold…”, “cannot borrow more than the lender funded” |
| 8 | Probing one's own limit by asking again and again | One open advance at a time and a per-merchant cooldown; each rejection is a public record | test “blocks a second draw while a loan is open, and enforces the application cooldown” |
| 9 | Someone else probing a merchant's revenue with proofs | Only the merchant can create a revenue proof about themselves | test “only a registered merchant can prove things about their own revenue” |
| 10 | Re-entrancy during token transfers | `nonReentrant` on every function that moves tokens | OpenZeppelin `ReentrancyGuard` |
| 11 | Lender walks away with more than was repaid, or claims twice | Claim pays only the escrow, once | tests “default: only the lender, only after the term…”, “merchant can repay early…” |
| 12 | FHE gas/HCU exhaustion when many days expire at once | Expired buckets are summed pairwise (depth log₂ 30) | test “expires many separate days in one refresh” |
| 13 | Leaked keys | No key is in Git, logs or the browser bundle. Server keys live in env vars; the build output and source are scanned for every testnet key before each commit (0 found) | `.gitignore`, `docs/DECISIONS.md` D11 |
| 14 | Abuse of the simulated-customer endpoint | Per-merchant rate limit (one per 20 s, 25 a day per server instance); testnet only; returns no amounts | `web/app/api/simulate/route.ts` |
| 15 | A merchant locked out by a missing access grant (every payment reverts) | Every new or replaced encrypted value gets `FHE.allowThis` and its readers, including after the revenue window moves | test “a 30-day-old sale drops out: payments and unsealing still work” (fails without the fix, `docs/DECISIONS.md` D19) |
| 16 | Accounting drifts from what actually moved | Liquidity, escrow and revenue change only by the amount a token transfer returned | test “liquidity drops by the advance actually sent…” |

## Known gaps (not fixed in the hackathon build)

- **No independent audit.** Required before any mainnet deployment.
- **Metadata is public:** addresses, timing and payer counts (see `docs/PRIVACY.md`).
- **Many proofs leak a range.** Each revenue proof publishes one bit. A merchant who publishes many thresholds lets anyone narrow down their revenue. It is the merchant's own choice, and the app shows every proof they have issued.
- **A repaid but unproven advance can be marked defaulted.** After the term, the lender may close an active advance as defaulted. The contract cannot see an encrypted `owed == 0` without a KMS-proven settlement, so if the merchant never pressed “Prove it’s repaid”, a fully repaid advance can end up labelled defaulted. The lender gains nothing (they receive the same escrow either way), but the merchant's public record is wrong. The merchant desk tells the merchant to prove repayment before the term ends. A production version would require a fresh settlement check before a default.
- **The simulator's rate limit is per merchant and per server instance**, not global. Someone who registers many merchants could use up its test BNB. Fine for a testnet demo; production would not have a simulator.
- **Wash trading with real money** is costly but possible; production needs payer reputation and KYC'd payers.
- **Operator permission** (ERC-7984 `setOperator`) lets Accrue move a user's tokens for one year. Accrue only moves what each function needs, but a bug in Accrue would affect approved balances. An audit and shorter permissions would reduce this.

## Reporting

This is a hackathon project. Please open an issue in the repository for anything you find.

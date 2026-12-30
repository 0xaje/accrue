# Accrue | Field trial and pitch

## Pilot hypothesis

A merchant whose checkout provider can attest to sales may prefer a threshold decision over sending a complete statement to a financing provider. A lender may require additional identity, repayment and dispute controls. Both claims need direct testing.

Invite three merchants, a lender and a payment operations specialist. Ask permission before recording feedback. Use synthetic data and dedicated test wallets. Do not collect customer files, names, production wallet details or revenue history.

| Task | Measure | Pass condition |
|---|---|---|
| Explain processor receipt versus ordinary payment | Unaided explanation | Participant identifies the trusted provider and refund policy |
| Forecast a slow month | Predicted shortfall | Correctly identifies unpaid debt despite eligibility |
| Unseal one receipt | Time, retries, signatures | Understands zero delivery and who sees the result |
| Switch wallets after consent | Residual private data | Previous amounts disappear |
| Recover a cancelled signature | Time and transactions | No duplicate transfer |
| Explain lender delivery | Explanation of claim and residual | Can distinguish processed claim from confirmed payout |

Record device, anonymous role, consent, duration, first blocking step, exact feedback if authorized, product change and retest. Publish the number attempted alongside completions, medians and failures. No sessions with independent merchants or lenders are claimed.

## Three-minute recording script

| Time | Screen and narration |
|---|---|
| 0–20s | Ada needs flour before a rush. Her lender needs confidence in sales. Sharing customer-level receipts would reveal her business relationships. |
| 20–45s | Open the recorded v2 replay. Two payments total $500 in disclosed demo dollars. Show what the public sees, then the merchant. |
| 45–75s | Switch to the clearly labelled pilot sandbox. Two verified sales plus $500 of ordinary payments look like $1,000. A $150 return leaves only $350 eligible. The $400 request fails. |
| 75–100s | Show the processor ledger and net receipt. Explain who attests to commercial facts, what remains encrypted and why one active day is insufficient. Use actual evidence with dates, never a simulated result labelled live. |
| 100–125s | Choose Full payoff. A $300 advance with an 8% fee requires $324. At $18 per trading day and a 20% share it takes 90 days. Show a closure and discuss the shortfall. |
| 125–155s | Return to the separate v2 recorded loan. Two routed sales retire the $432 obligation. Open the verified claim receipt. Explain that only the lender can confirm its actual delivery. |
| 155–180s | Show the evidence, source and remaining pilot limits. Ask a merchant and lender to evaluate the product with test data. |

## Business model to validate

Compare a fixed software subscription for payment providers with a disclosed per-serviced-advance fee. Ask who pays, which integration cost matters, who bears credit losses, what recourse exists after customers move elsewhere and how disputes are handled. No unit economics or adoption figures are asserted.

## Article draft

A payment receipt can prove money moved. It cannot tell a lender whether the payment was a commercial sale. Accrue tackles these two questions separately. The open demo shows an advance repaid from encrypted sales. A separate processor pilot checks encrypted receipts against an issuer's record, subtracts later returns and excludes unconfirmed payments from borrowing power.

The lender can check a decision without receiving a copy of every receipt. The processor still knows the commercial transaction. Timing and wallet addresses remain visible. A merchant's future sales can fall, and off-platform sales never repay the loan. Try the slow-month example before reviewing the recorded settlement. All examples use mock assets on BSC testnet or a labelled local simulation.

Before publication, include the final site, code, test evidence and video links. Obtain approval before posting or submitting.

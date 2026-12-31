# Accrue submission kit · drafts for owner review

## One sentence

Accrue uses Zama FHE on BNB Smart Chain to check whether a merchant qualifies for working capital and collect repayments from future sales without publishing individual amounts.

## Three-minute demo script

Each row lasts ten seconds. The video uses synthetic narration, actual screens and voluntarily disclosed test data.

| Seconds | Screen | Narration |
|---|---|---|
| 0-10 | Flour for the holiday rush | Ada needs four hundred dollars for flour. Sharing every sale with a lender could expose her busiest days and her margins. |
| 10-20 | Two private payments | Ada receives three hundred dollars, then two hundred. She can check the amount of each transfer before fulfilling an order. |
| 20-30 | What can a stranger see? | Wallet addresses and timing remain public. Amounts stay encrypted. Participants chose to disclose the test figures in this replay. |
| 30-40 | A yes or no answer | Zama computes on encrypted sales. The contract verifies a signed answer to a simple question. Did sales reach four hundred dollars? |
| 40-50 | Access by consent | An accountant can review a dated snapshot. That permission covers one snapshot. It gives no automatic access to future sales. |
| 50-60 | A request fails | Ada tries nine hundred dollars. The offer limits borrowing to one times qualifying sales. No funds move on rejection. |
| 60-70 | A smaller request passes | After the cooldown, four hundred dollars qualifies. The eight percent fee brings the total due to four hundred and thirty two. |
| 70-80 | Repay at checkout | A thousand dollar sale sends two hundred dollars to repayment escrow. Ada retains eight hundred dollars for her business. |
| 80-90 | Protect the sales history | The lender can see funded principal. Access to changing debt is denied because balance changes could reveal individual sales. |
| 90-100 | The lender collects | A second sale clears the remaining debt. The lender collects four hundred and thirty two dollars. All four wallet changes reconcile. |
| 100-110 | Could Ada afford it? | Those later sales were unusually strong. At five hundred dollars a month, repayment takes about a hundred and thirty days. |
| 110-120 | A smaller, safer limit | The updated pilot checks affordability under encryption. Projected collections of three hundred dollars must cover both the advance and the fee. |
| 120-130 | Which sales count? | A simulated issuer supplies test orders. Zama checks encrypted amounts against settled payments. The contract counts verified sales after refunds and excludes payments from the financing lender. |
| 130-140 | Refunds can change a decision | Here a return reduces borrowing power. The issuer knows the order. The lender still cannot read the merchant's underlying sales. |
| 140-150 | One day is too short | In the original pilot, a synthetic issuer confirmed two purchases. After a refund, three hundred fifty dollars remained. One trading day failed. |
| 150-160 | A second trading day | On day two, fifty dollars qualified. A later payment routed fifty four dollars to the lender. This run preceded the new affordability check. |
| 160-170 | Sales can fall | The slow month shows what happens when sales fall. Only payments through Accrue service the advance. A forecast cannot guarantee repayment. |
| 170-180 | Check the evidence | Try the wallet-free replay, inspect the receipts and change the assumptions. Accrue runs on B N B Smart Chain testnet with Zama. |

## Draft X thread

1. Ada needs $400 for flour. Would you share every customer receipt just to prove your bakery qualifies? We built Accrue for the BNB Privacy Hackathon with @zama and @BNBCHAIN. Try it without a wallet at https://accrue-credit.vercel.app/judge
2. Zama lets a contract check encrypted sales and split future payments. A public debt balance could reveal each sale by subtraction. Only the merchant can read that changing balance. Wallet addresses, timing, decisions and milestones can still reveal information.
3. In our open v2 testnet replay, two sales repaid $432. Those were unusually large orders. At $500 in monthly sales, a 20% share would collect only $300 over 90 days. If sales go elsewhere, automatic repayments can stop.
4. Our separate verified pilot matches settled receipts against a simulated processor’s records and subtracts returns. Two trading days and buyer limits help screen sales. We still rely on the issuer to check orders and investigate collusion.
5. In the earlier two-day pilot, a $50 advance repaid $54. The upgraded contract also caps advances using projected repayments. Its first-day decline only tests the trading-day requirement. Separate testnet receipts are at https://accrue-credit.vercel.app/verified
6. Try $400 and then $250 in the local simulation. Check the rules and test evidence at https://github.com/0xaje/accrue. All figures are test amounts. #ZamaDeveloperProgram

Before publication, refresh the status in post 5 and attach the approved video. This is an unpublished draft.

## Optional field research after the demo

Invite three merchants and one lender with their consent. Ask each merchant to explain the fee, timing and public information after trying the planner. Ask which sales records they would disclose and when they would decline a loan. Ask the lender what evidence they would require before accepting invoice volume and how they would handle refunds. Record task completion, confusion, time, direct quotes with permission and resulting changes. No interviews are claimed here.

## Owner checklist

- Open the [guided replay](https://accrue-credit.vercel.app/judge) and compare the merchant and public views. Explain which amounts Zama keeps encrypted and which decisions become public.
- Inspect a BSC testnet receipt and trace repayment through collection. Distinguish the recorded loan from the local simulation and the separate [verified revenue pilots](PROCESSOR.md). The pilots use synthetic orders. No external payment account is needed.

Confirm public code, live app, published X thread or article and three-minute video all open while signed out. Check the [HackQuest track](https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon) and [Zama brief](https://www.zama.org/post/zama-developer-program-mainnet-season-6-build-confidential-finance-on-bnb-chain). Submit before 15 January 2027 at 23:59 UTC. Publication and submission require owner approval.

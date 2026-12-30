# Accrue v2 release checklist

## Current boundary

This branch is a testnet release candidate. The existing address is immutable v1. The app blocks v1 writes, including the simulator. Prior loans and grants remain on the earlier contract. Keep a separate path to the original client for outstanding v1 operations and do not remove it until historical positions have been reconciled.

## Reproduce locally

Use Node 24 and the locked dependencies. Follow the README checks. The mock suite advances local block time at startup to account for cold-start permit timing. Network checking in the client is a convenience. Verify the contract and deployment records independently.

For the browser check, install playwright-core 1.66.1 in the web package without saving it and use BROWSER_CHANNEL=chrome for installed Chrome, or install the matching Chromium using the workflow. Run node test/smoke.mjs in web after a production build. The script starts a loopback-only server on 3197, exercises the replay, checks both viewport widths and closes the server.

## Fresh BSC testnet run

1. Archive the current deployment and evidence files first. Use a clean wallet set dedicated to testnet and only mock assets. The ignored wallets/testnet-wallets.json supplies roles deployer, merchant, lender, simulator, stranger and auditor. Use separate wallets. Gas is also needed by the second derived customer. Inspect the runner for the derivation and fund the public addresses only. Never post or commit the wallet file.
2. In contracts, run npm run deploy:bsc with ACCRUE_DEPLOYER set to the dedicated deployment address. Alternatively, after the local checks, run node scripts/deploy.mjs with BSC_TESTNET_PRIVATE_KEY supplied by a local secret manager. The script refuses chains other than 97. It deploys the open demo contract. Save the compiler input and verify the source on testnet BscScan.
3. Confirm VERSION() returns 2, token and constructor values match the deployment record and runtime size is below the chain limit. Check timestamps against a live block. Do not send users to this version until you have confirmed the proof and settlement paths.
4. In contracts run node scripts/testnet-e2e.mjs. Use a new deployment and unused merchant. Keep the simulator offline during the run. Budget for a 600-second cooldown. The runner checks signed decisions, access denials, payouts and closing wallet deltas, then seeds the Starter capital offer. A failure can leave actual testnet state. Inspect receipts before retrying.
5. Run node scripts/gas-report.mjs and update GAS.md with the resulting v2 measurements. In web, run npm run abi, npm test, npm run typecheck and npm run build. The v1 replay stays in lib/replay-v1.json. Check that the generated deployment and new evidence identify the same v2 address. Remove stale address overrides.
6. Confirm the updated merchant can unseal $500, while a stranger and lender get an entitlement denial. Grant the auditor one snapshot. Test a later sale, a wallet switch during unsealing and revocation. Confirm the auditor cannot open current totals. Check that an unaffordable checkout displays zero on the authorized receipt.
7. Using test dollars, request $5 from Starter capital after two successful simulator payments. Reveal the approval, route a third sale, verify settlement and have the lender collect. Never count a rejected or pending request as completed. Repeat on a phone and a fresh desktop profile.
8. Measure time to first payment, encryption, mining, proof reveal and claim. Log failures, retries and number of signatures. Publish trial counts and median times after at least five sessions. No live v2 latencies have been measured in this workspace.

## Pilot boundary

InvoiceAccrue is an independent contract integration prototype with its own storage. Deploy it separately with the test token and a trusted provider address. The provider signs authorizeInvoice for a unique opaque reference, payer, merchant, encrypted input handle and future expiry. The authorized payer submits the same input and its proof to pay. The reference and handle are single-use, including if a successful transaction moves zero. A reverted transaction leaves the authorization in place. Use a new reference for corrections. The reference should never contain an invoice number that can be associated with a person.

A provider must independently verify the economic sale and finality before issuing the authorization. Amount matching against commercial records, disputed payments, corrections and fraud review remain provider responsibilities. There is no live provider integration, refund ledger or end-user pilot UI. Ordinary simulator payments on Accrue cannot populate this ledger. Do not present the open demo as a credit bureau.

## Before any production use

Independent audit, partner and compliance review, operating procedures, credit policy, reconciliation, refund handling, hosted relayer configuration, monitoring, explicit operator expiry in the wallet, scalable indexed reads and a shared service budget remain open. The simulator is for testnet only. Its concurrency lock and limits are per process. Remove it and the local development signer before any financial deployment.

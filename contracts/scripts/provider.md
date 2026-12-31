# Optional Paystack test adapter

This standalone experiment is outside the hackathon demo and its evidence. Run commands from the contracts directory.

The issuer runs this locally. The web app never receives the issuer key, processor secret or order data. The starting point is a merchant-controlled order database that has already matched the business, private processor reference and payer to a test checkout. The issuer is accountable for that association. A processor charge and the testnet checkout are two representations of the test sale. Do not charge a real customer.

Use a USD-enabled Paystack test account. Provide PAYSTACK_SECRET_KEY and a stable, random ACCRUE_REFERENCE_SECRET of at least 32 characters through local secret storage. Keep that reference secret stable across key rotation. Put the private order file outside Git. Required fields are kind (sale), chainId (97), core, ledger, merchant, payer, payment (one-based receipt number), currency (USD), transactionId (integer), reference and cents (integer). For a refund use kind refund, the original transactionId, refundId and the refund amount in cents.

Run node scripts/provider.mjs PATH for a read-only reconciliation. The adapter re-fetches the processor record from the [transaction verification](https://paystack.com/docs/api/transaction/) or [refund](https://paystack.com/docs/api/refund/) API. Only successful test charges or processed test refunds with matching identifiers, domain, currency and amount pass. No webhook payload is trusted. To submit a test record to the contract, set ACCRUE_VERIFIED_CORE, ACCRUE_VERIFIED_LEDGER and ACCRUE_ISSUER_KEY, then add --submit. The configured signer must match the registry. Reconcile the receipt and private amount after submission.

A refund received before the sale needs reprocessing after confirmation. Hold the merchant while data is unresolved. This is a manual test adapter, with no automatic dispute feed, durable ingestion queue, settlement guarantee or real processor partnership. Never use production credentials. No external processor test is claimed without a recorded sandbox run.

# AGENTS.md — rules for anyone (human or AI) working on Accrue

Accrue is a confidential revenue-based credit app on BNB Chain using Zama FHEVM. Built for the BNB Privacy Hackathon 2026, Zama track. Testnet only.

## Layout
- `contracts/` — Hardhat 3 + `@fhevm/hardhat-plugin-v3`. `contracts/Accrue.sol` is the product. `test/Accrue.ts` must stay green (`npm test`).
- `web/` — Next.js app (wagmi + `@zama-fhe/react-sdk`). API routes are the backend.
- `deployments/` — addresses and the testnet evidence log. Never edit by hand.
- `docs/` — SPEC, PRIVACY, DECISIONS, PROGRESS.

## Rules
1. Never commit, print, log or screenshot a private key, seed phrase or API key. Keys live in `wallets/` (git-ignored) or env vars.
2. Never fabricate transaction hashes, balances, test results or users. Label simulations as simulations.
3. Every new encrypted value needs `FHE.allowThis` and explicit `FHE.allow` for each reader. Update `docs/PRIVACY.md` when you change who can decrypt what.
4. Use only the amount an ERC-7984 transfer returns, never the amount requested.
5. Reveal functions accept only stored handles and must check KMS signatures.
6. App code imports `@zama-fhe/sdk` / `@zama-fhe/react-sdk`, never `@fhevm/sdk` or the deprecated relayer SDK.
7. Decrypt only after a user click; reset decrypted state when the account or chain changes.
8. Record design choices in `docs/DECISIONS.md` and status in `docs/PROGRESS.md`.
9. Ask the owner before: making the repo public, spending real money, deploying to mainnet, submitting to the hackathon.

# Accrue

**Your sales are your credit. Nobody else needs to see them.**

Accrue is confidential revenue-based financing on **BNB Chain**, built with **Zama FHEVM**. A small business gets paid in encrypted stablecoins, qualifies for an advance without opening its books, and repays it automatically from a share of each later sale. Lenders get certainty. Competitors get ciphertext.

> BNB Privacy Hackathon 2026 · Zama track · live on BSC testnet · test dollars only

| | |
|---|---|
| Contract (BSC testnet) | [`0x2594222d35d2a6366f82df6d0d421976e0b745f0`](https://testnet.bscscan.com/address/0x2594222d35d2a6366f82df6d0d421976e0b745f0#code) · source verified on BscScan |
| Deployed by | [`0xa1F8752F6E3d8589eCdf1D726F5f661b4B3db842`](https://testnet.bscscan.com/address/0xa1F8752F6E3d8589eCdf1D726F5f661b4B3db842), a wallet used only for deployment |
| Token | Zama's official confidential USDC mock, [`cUSDCMock 0xbD87…9E78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) (ERC-7984) |
| Live app | [accrue-credit.vercel.app](https://accrue-credit.vercel.app) |
| Demo video | _to be added_ |

## The problem

Ada sells 40 loaves a day and needs $400 for flour before the holiday rush. The bank wants six months of statements and a guarantor. The fintech lender wants a live login to her payment account. A public blockchain would show every sale to every competitor, forever.

Revenue-based financing (an advance repaid as a share of future sales) fits her well, but it has always meant handing a lender full access to her books.

## How Accrue works

1. **Get paid.** Customers pay through an Accrue checkout link in confidential dollars. The browser encrypts the amount with Zama FHE before it is sent.
2. **Build a private record.** Accrue keeps an encrypted 30-day rolling revenue figure and a lifetime figure. They are built from the payments themselves, so they cannot be faked with a spreadsheet.
3. **Borrow.** Lenders publish offers in the open: advance ratio, repayment share, fee, minimum revenue, minimum distinct customers, cap and term. The merchant asks for an encrypted amount.
4. **FHE decides.** On ciphertexts: `approved = revenue ≥ min ∧ ask ≤ min(revenue × ratio, cap) ∧ ask ≤ liquidity`. If the check fails, an encrypted zero moves. The world learns one KMS-signed bit.
5. **Repay without thinking.** Every later sale is split under encryption: `repay = min(sale × share, owed)` goes to escrow, and the rest goes to the merchant. Settlement (`owed == 0`) and progress (≥25/50/75 %) are published as KMS-signed bits.

And around it:

- **Prove it without showing it.** A merchant proves “my 30-day revenue is at least $X” to a landlord, supplier or grant officer. The comparison runs on ciphertext; the world sees one KMS-verified yes or no on a shareable proof page, never the figure.
- **Payment history, statements and receipts.** The contract keeps a record of every payment, so history never disappears when a public RPC prunes old logs. The merchant unseals any or all payments, downloads a monthly statement (print/PDF or CSV), and every payment has a permanent receipt page that only the merchant and that customer can open.
- **Counter QR code.** A printable card for the checkout link, so a shop can take confidential payments at the till.
- **Cash out.** Unshield confidential dollars back to ordinary test USDC (Zama's two-step unwrap).
- **Live lenses.** The Public view shows real payments as the merchant, an auditor, a lender and the public would see them, and lets any wallet try to unseal them (and get refused).
- **Guided demo** at `/demo`: five steps, each ticked from on-chain state for your wallet. Three simulated customers (server wallets) make it possible alone.
- **Activity log** of everything your browser did, with transaction links. “Who can see this” is written under every sealed number.

## What stays encrypted, and who can decrypt it

| Value | Merchant | Lender | Auditor | Public |
|---|:-:|:-:|:-:|:-:|
| Each payment amount | ✅ | ❌ | ❌ | ❌ |
| 30-day and lifetime revenue | ✅ | ❌ | ✅ if the merchant grants | ❌ |
| Requested amount, advance, amount owed | ✅ | ✅ | ❌ | ❌ |
| Per-sale repayments (escrow) | ✅ | ❌ (claims once at the end) | ❌ | ❌ |
| Offer liquidity | ❌ | ✅ | ❌ | ❌ |
| Approved / repaid / milestone / revenue proof | 1 bit, public, KMS-verified on-chain | | | |

Full model, including what is deliberately public and the honest limits: [docs/PRIVACY.md](docs/PRIVACY.md).

## Proof it works

- **34 contract tests** on Zama's FHEVM mock cover the full lifecycle and the attacks: a stranger decrypting, input replay, unaffordable payments, over-limit draws, forged reveals, wash trading, a lender paying its own borrower, double draws, defaults, capped withdrawals, revenue proofs (true, false, forged, repeated, and probing by outsiders), the payment records and activity index, and an advance requested on the day old sales expire (a bug found in review; the test fails without the fix). Run with `cd contracts && npm test`.
- **A full run on BSC testnet** with real Zama encryption, relayer and KMS: [deployments/bsc-testnet-e2e.json](deployments/bsc-testnet-e2e.json), also rendered at `/evidence` in the app. 52 recorded steps and 31 real transactions, including:
  - every wallet's confidential balance is unsealed at the start and the end, and each change matches the expected figure exactly (merchant +$1,468, lender +$432, customers +$700 and +$800);
  - the payment records are read back from the contract, and the merchant unseals $300 and $200 from them;
  - the merchant unseals $500 of revenue, while the stranger and the lender are refused by the Zama ACL;
  - the auditor reads the revenue only after the merchant grants access;
  - a $900 request against $500 of revenue gets a KMS-verified `approved = false`, and $0 moves;
  - a $400 request is approved; the lender unseals $432 owed;
  - a $1,000 sale auto-repays $200; the lender is refused when reading the escrow;
  - revenue proofs: “at least $400” is verified `true` and “at least $5,000” is verified `false`, and the figure is never decrypted;
  - the 25 % milestone is proven; the loan is settled with a KMS-verified `repaid = true`; the lender claims exactly $432.
- **The production web build was scanned for every test key: 0 matches.**

## Built with

- [BNB Chain](https://www.bnbchain.org): BSC testnet (chain 97)
- [Zama FHEVM](https://docs.zama.org): `@fhevm/solidity` 0.14, `@zama-fhe/sdk` / `@zama-fhe/react-sdk` 3.9, the Hardhat plugin, and the shared testnet relayer (no API key needed)
- [OpenZeppelin Confidential Contracts](https://github.com/OpenZeppelin/openzeppelin-confidential-contracts): the ERC-7984 interface
- Next.js 16, wagmi 3, viem, Tailwind 4

## Repository

```
contracts/   Hardhat 3 + Zama plugin · Accrue.sol · tests · deploy and testnet scripts
web/         Next.js app · API routes are the backend (customer simulator)
deployments/ addresses and the recorded testnet run
docs/        SPEC · PRIVACY · SECURITY · GAS · MAINNET · DECISIONS · PROGRESS
```

## Run it

Requirements: Node 22+, a wallet with BSC testnet BNB ([faucet](https://www.bnbchain.org/en/testnet-faucet)).

```bash
# contracts
cd contracts && npm install && npm test

# web app
cd web && npm install && npm run dev      # http://localhost:3000
```

The app reads the deployed addresses from `deployments/bsc-testnet.json`. To run the customer simulator, set `SIMULATOR_PRIVATE_KEY` (a throwaway testnet key) as a server environment variable. See [.env.example](.env.example). Never commit keys.

Deploy your own copy from `contracts/`: set `BSC_TESTNET_PRIVATE_KEY` and `ACCRUE_DEPLOYER` (your address) in the environment, run `npm test && npx hardhat compile`, then `node scripts/deploy.mjs`. It refuses any other chain than BSC testnet and any wallet other than `ACCRUE_DEPLOYER`.

## Security, costs and the path to mainnet

- [docs/SECURITY.md](docs/SECURITY.md): 16 threats, the defence for each and the test that proves it, plus known gaps.
- [docs/GAS.md](docs/GAS.md): gas per function, measured from the real testnet transactions.
- [docs/MAINNET.md](docs/MAINNET.md): what is in place (Zama's registry lists BSC mainnet) and what remains: an audit, a real confidential stablecoin, the relayer key behind a backend, licensed lenders, payer KYC.

## Licence

MIT. See [LICENSE](LICENSE).

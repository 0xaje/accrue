# V2 deployment boundary

V2 is deployed on BSC testnet. See the [deployment record](../deployments/bsc-testnet.json). Its web client requests one hour of operator access and offers revocation. Only the release checklist describes v2. Validate production availability independently before making any mainnet plans.

## Archived v1 roadmap

# Path to mainnet

Accrue runs on BSC testnet today. This is what stands between it and BNB Smart Chain mainnet, split into what is already in place and what is still to do. Nothing here has been deployed to mainnet.

## Already in place

- **Zama runs on BSC mainnet.** Zama's official protocol registry (`zama-ai/protocol-registry`, `mainnet.json`) lists BSC, chain id 56, with its ACL, FHEVM executor, input verifier and KMS verifier contracts. The contract inherits `ZamaMultiChainConfig`, which selects the right protocol addresses per chain.
- **Measured costs.** Every function's real gas use is in [GAS.md](GAS.md), from 31 testnet transactions. The heaviest calls (`requestAdvance`, `pay`) use about 1.2–1.5 million gas.
- **Security model and tests.** 34 tests, including forged reveals, replayed inputs, wash-trading rules and access-list refusals. See [SECURITY.md](SECURITY.md).
- **Privacy model written down.** Who can decrypt every value, and what is deliberately public: [PRIVACY.md](PRIVACY.md).
- **A full live cycle.** Register, get paid, prove revenue, borrow, repay, settle and claim on BSC testnet, recorded with transaction links in `deployments/bsc-testnet-e2e.json`.
- **No secrets in the app.** Keys stay in server env vars; the browser bundle was scanned.

## To do before mainnet

| Item | Why | Notes |
|---|---|---|
| Independent security audit | Accrue holds lenders' funds and operator permissions | Highest priority |
| Real confidential stablecoin | cUSDCMock is a test token | Use a production ERC-7984 wrapper of a real stablecoin listed for BSC by Zama |
| Relayer API key behind a backend | Zama's mainnet relayer needs a key; testnet does not | Proxy relayer calls through a server route so the key never reaches the browser |
| SDK chain config for BSC mainnet | The installed SDK version ships presets for BSC testnet, Ethereum and Sepolia | Build the config from the registry's BSC addresses, or upgrade when a preset ships |
| Licensed lending partners | Lending is regulated | Accrue is the technology; lenders hold the licences |
| Payer reputation and KYC'd payers | Wash trading with real money is costly but possible | Raises the cost of faking revenue further |
| Longer application cooldown | 10 minutes is a testnet setting | Days in production, set at deployment |
| Shorter operator permissions | One year is generous | Per-session or per-amount permissions |
| Remove the customer simulator | It is a demo tool | Delete `web/app/api/simulate` from production builds |
| Several advances per merchant, monitoring, incident runbook | Production operations | |

## Mainnet deployment itself

Deploying to mainnet spends real BNB and is irreversible, so it needs the owner's explicit approval. `contracts/scripts/deploy.mjs` refuses any chain except BSC testnet on purpose.

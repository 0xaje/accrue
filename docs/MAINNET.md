# Testnet boundaries and production gaps

Accrue runs on BSC testnet (chain 97) with mock tokens. The [open demo](../deployments/bsc-testnet.json), [original pilot](../deployments/verified-bsc-testnet.json) and [affordability pilot](../deployments/affordability-bsc-testnet.json) have separate sales and loan histories. An accessible demo is not a production lending service. The release makes no claim about current mainnet availability.

## What the tests establish

- The [open v2 run](../deployments/bsc-testnet-e2e.json) covers encrypted payments, permissions, a rejected application, financing and repayment. [Gas measurements](GAS.md) concern that testnet workload.
- The original pilot [completed a two-day loan](../deployments/verified-second-day.json) with synthetic orders. The upgraded pilot has separate [day-one evidence](../deployments/affordability-run.json). A simulated forecast cannot establish a future collection.
- The contract tests cover access decisions, refund accounting, settlement and failure cases. See [security boundaries](SECURITY.md) and the [privacy matrix](PRIVACY.md). Tests do not replace an independent audit.

## Work before real funds

| Area | Remaining validation |
|---|---|
| Commercial sales | Reconcile real processor records under consent, handle disputes and returns, assess related buyers and investigate collusion. An encrypted match cannot prove an order was genuine. |
| Collections | Test revenue declines, payment diversion, defaults and recoveries with an appropriate lending partner. Only routed sales repay automatically. |
| User permissions | Review operator expiry, revocation and recovery. A snapshot already disclosed cannot be recalled. Assess inference risks from public outcomes and timing. |
| Infrastructure | Confirm network and SDK support, token behavior, relayer access, monitoring, gas budgets and incident response. Remove test-only signers and the customer simulator. |
| Governance | Obtain independent contract, operational and jurisdiction-specific legal reviews before any production decision. |

No mainnet deployment is authorized. See the [testnet release checks](RELEASE.md).

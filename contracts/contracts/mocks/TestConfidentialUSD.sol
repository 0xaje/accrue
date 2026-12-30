// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";

/// @notice TEST ONLY. A mintable ERC-7984 token used by the local test suite.
///         On BSC testnet Accrue uses Zama's official cUSDCMock wrapper instead.
contract TestConfidentialUSD is ZamaMultiChainConfig, ERC7984 {
    constructor() ERC7984("Test Confidential USD", "tcUSD", "") {}

    bool public simulateShortDelivery;

    function setShortDelivery(bool enabled) external {
        simulateShortDelivery = enabled;
    }

    function confidentialTransfer(address to, euint64 amount) public override returns (euint64) {
        if (!simulateShortDelivery) return super.confidentialTransfer(to, amount);
        require(FHE.isAllowed(amount, msg.sender));
        return _transfer(msg.sender, to, FHE.mulDiv(amount, uint64(1), uint64(2)));
    }

    function mint(address to, uint64 amount) external {
        _mint(to, FHE.asEuint64(amount));
    }
}

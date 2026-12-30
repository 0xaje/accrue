// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Accrue} from "./Accrue.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {externalEuint64} from "@fhevm/solidity/lib/FHE.sol";

/// @notice Optional pilot isolated from the open demo. A checkout provider
/// authorizes a single encrypted payment per finalized invoice via a signed tx.
/// The provider is trusted for the economic facts, including refund policy.
/// No plaintext amounts or customer identifiers belong in invoice references.
contract InvoiceAccrue is Accrue {
    address public immutable provider;
    mapping(bytes32 => bool) public invoiceUsed;
    mapping(bytes32 => bool) public handleUsed;
    mapping(bytes32 => uint64) private _validUntil;

    error NotProvider();
    error InvalidInvoice();
    event InvoiceAuthorized(bytes32 indexed referenceId, bytes32 indexed authorization, uint64 expiry);
    event AuthorizationConsumed(bytes32 indexed authorization);

    constructor(IERC7984 asset, address provider_) Accrue(asset, 86400, 30, 600) {
        if (provider_ == address(0)) revert InvalidInvoice();
        provider = provider_;
    }

    function authorizeInvoice(
        bytes32 referenceId, address payer, address merchant, externalEuint64 amount, uint64 expiry
    ) external {
        if (msg.sender != provider) revert NotProvider();
        bytes32 handle = externalEuint64.unwrap(amount);
        if (referenceId == 0 || invoiceUsed[referenceId] || handleUsed[handle] ||
            handle == 0 || expiry <= block.timestamp || payer == address(0) ||
            merchant == address(0) || merchant == payer) revert InvalidInvoice();
        bytes32 authorization = keccak256(abi.encode(payer, merchant, handle));
        invoiceUsed[referenceId] = true;
        handleUsed[handle] = true;
        _validUntil[authorization] = expiry;
        emit InvoiceAuthorized(referenceId, authorization, expiry);
    }

    function pay(address merchant, externalEuint64 amount, bytes calldata proof) public override {
        bytes32 authorization = keccak256(abi.encode(msg.sender, merchant, externalEuint64.unwrap(amount)));
        if (_validUntil[authorization] <= block.timestamp) revert InvalidInvoice();
        delete _validUntil[authorization];
        emit AuthorizationConsumed(authorization);
        super.pay(merchant, amount, proof);
    }
}

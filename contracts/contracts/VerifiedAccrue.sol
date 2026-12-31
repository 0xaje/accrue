// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Accrue} from "./Accrue.sol";
import {FHE, ebool, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";

/// Isolated test pilot. Ordinary checkout still repays existing debt, but cannot
/// increase borrowing power without a matching processor confirmation.
contract VerifiedAccrue is Accrue {
    VerifiedLedger public immutable ledger;
    mapping(address => bool) public defaultHold;
    // Original transfer only. Any shortfall is part of the lender's aggregate retry credit.
    mapping(uint256 => euint64) public claimReceipt;
    function _recordClaim(uint256 loanId, euint64 sent) internal override {
        claimReceipt[loanId] = sent;
    }
    error CreditHold();

    constructor(IERC7984 asset, address provider, address admin) Accrue(asset, 86400, 30, 600) {
        ledger = new VerifiedLedger(provider, admin);
    }

    function receiptForLedger(address merchant, uint256 number) external returns (address, uint64, euint64) {
        if (msg.sender != address(ledger) || number == 0 || number > _payments[merchant].length) revert UnknownPayment();
        PaymentRecord storage r = _payments[merchant][number - 1];
        FHE.allowTransient(r.amount, msg.sender);
        return (r.payer, uint64(r.at / dayLength), r.amount);
    }

    function _creditProfile(Merchant storage, Offer storage o) internal override returns (euint64, euint64) {
        if (defaultHold[msg.sender]) revert CreditHold();
        return ledger.assess(msg.sender, o.lender);
    }

    // Forecast at the trailing 30-day net pace. Floor once in token units.
    // Only public terms choose this shortcut. The offer ratio never exceeds 2x,
    // so a larger capacity cannot bind and need not enter encrypted arithmetic.
    function _advanceLimit(euint64 basis, Offer storage o) internal override returns (euint64) {
        euint64 limit = super._advanceLimit(basis, o);
        uint64 numerator = uint64(o.termDays) * o.repayBps;
        uint64 denominator = 30 * (BPS + o.feeBps);
        if (numerator >= 2 * denominator) return limit;
        return FHE.min(limit, FHE.mulDiv(basis, numerator, denominator));
    }

    function _onDefault(address merchant) internal override {
        defaultHold[merchant] = true;
    }

    // Anyone can trigger an already-closed payout. Accrue fixes the recipient
    // and assigns any residual exclusively to the offer's lender.
    function _canCollect(address) internal pure override returns (bool) { return true; }
}

/// Bounded pilot cohort. Opaque references identify finalized sales and corrections.
/// A correction adjusts underwriting only. The processor handles cash refunds.
contract VerifiedLedger is ZamaMultiChainConfig {
    uint8 public constant SLOTS = 8;
    uint64 private constant MAX_UNITS = 1_000_000_000_000;
    address public immutable admin;
    VerifiedAccrue public immutable core;
    address public provider;
    bool public paused;
    mapping(address => bool) public disputed;
    mapping(bytes32 => bool) public used;
    mapping(address => mapping(uint256 => bool)) public certified;

    struct Sale {
        address merchant;
        address payer;
        uint64 day;
        euint64 gross;
        euint64 net;
    }
    mapping(bytes32 => Sale) public sales;
    mapping(address => bytes32[SLOTS]) public window;
    event Confirmed(bytes32 indexed ref, address indexed merchant, uint256 payment);
    event Adjusted(bytes32 indexed ref, bytes32 indexed correction);
    event Governance(address indexed provider, bool paused);
    event Review(address indexed merchant, bool disputed);
    error Unauthorized();
    error InvalidRecord();
    error WindowFull();
    error Suspended();
    error StaleAssessment();
    uint256 private epoch;
    mapping(address => uint256) private revisions;
    struct Assessment { bytes32 stamp; euint64 basis; euint64 payers; }
    mapping(address => mapping(address => Assessment)) private prepared;

    function _stamp(address merchant) private view returns (bytes32) {
        return keccak256(abi.encode(block.timestamp / 1 days, revisions[merchant], epoch));
    }

    constructor(address issuer, address owner) {
        if (issuer == address(0) || owner == address(0) || issuer == owner) revert InvalidRecord();
        admin = owner;
        provider = issuer;
        core = VerifiedAccrue(msg.sender);
    }

    function configure(address next, bool stop) external {
        if (msg.sender != admin || next == address(0) || next == admin) revert Unauthorized();
        provider = next;
        ++epoch;
        paused = stop;
        emit Governance(next, stop);
    }

    function hold(address merchant, bool stop) external {
        if (msg.sender != admin) revert Unauthorized();
        ++revisions[merchant];
        disputed[merchant] = stop;
        emit Review(merchant, stop);
    }

    function _consume(bytes32 ref) private {
        if (msg.sender != provider) revert Unauthorized();
        if (paused) revert Suspended();
        if (ref == bytes32(0) || used[ref]) revert InvalidRecord();
        used[ref] = true;
    }

    function confirm(bytes32 ref, address merchant, address payer, uint256 number, uint64 expiry,
        externalEuint64 expected, bytes calldata proof) external {
        _consume(ref);
        if (certified[merchant][number] || expiry <= block.timestamp || merchant == provider ||
            payer == provider || payer == admin || merchant == admin) revert InvalidRecord();
        (address from, uint64 day, euint64 actual) = core.receiptForLedger(merchant, number);
        if (payer != from || day + 30 <= block.timestamp / 1 days) revert InvalidRecord();
        bytes32[SLOTS] storage slots = window[merchant];
        uint256 i;
        while (i < SLOTS && slots[i] != 0 && sales[slots[i]].day + 30 > block.timestamp / 1 days) ++i;
        if (i == SLOTS) revert WindowFull();
        slots[i] = ref;
        ++revisions[merchant];
        certified[merchant][number] = true;
        euint64 source = FHE.fromExternal(expected, proof);
        ebool matchAmount = FHE.and(FHE.eq(actual, source), FHE.le(actual, MAX_UNITS));
        euint64 gross = FHE.select(matchAmount, actual, FHE.asEuint64(0));
        FHE.allowThis(gross);
        FHE.allow(gross, merchant);
        sales[ref] = Sale(merchant, payer, day, gross, gross);
        emit Confirmed(ref, merchant, number);
    }

    function adjust(bytes32 ref, bytes32 correction, externalEuint64 refund, bytes calldata proof) external {
        _consume(correction);
        Sale storage s = sales[ref];
        if (s.merchant == address(0)) revert InvalidRecord();
        euint64 adjustment = FHE.fromExternal(refund, proof);
        s.net = FHE.sub(s.net, FHE.min(s.net, adjustment));
        FHE.allowThis(s.net);
        FHE.allow(s.net, s.merchant);
        ++revisions[s.merchant];
        emit Adjusted(ref, correction);
    }

    // No plaintext statistics leave the ledger. Ignore the financing wallet's
    // own payments. Group multiple purchases by payer and by UTC day.
    function assess(address merchant, address lender) external returns (euint64 basis, euint64 payers) {
        if (msg.sender != address(core)) revert Unauthorized();
        if (paused || disputed[merchant]) revert Suspended();
        Assessment storage a = prepared[merchant][lender];
        if (a.stamp != _stamp(merchant)) revert StaleAssessment();
        basis = a.basis;
        payers = a.payers;
        FHE.allowTransient(basis, msg.sender);
        FHE.allowTransient(payers, msg.sender);
    }

    function prepare(address lender) external {
        address merchant = msg.sender;
        if (paused || disputed[merchant]) revert Suspended();
        euint64 payers;
        bytes32[SLOTS] memory ids = window[merchant];
        euint64 gross = FHE.asEuint64(0);
        euint64 net = gross;
        euint64 largest = gross;
        euint64 activeDays = gross;
        payers = gross;
        for (uint256 i; i < SLOTS; ++i) {
            Sale storage s = sales[ids[i]];
            if (ids[i] == 0 || s.day + 30 <= block.timestamp / 1 days || s.payer == lender) continue;
            gross = FHE.add(gross, s.gross);
            net = FHE.add(net, s.net);
            bool firstPayer = true;
            bool firstDay = true;
            euint64 byPayer = s.net;
            euint64 byDay = s.net;
            for (uint256 j; j < SLOTS; ++j) {
                if (i == j || ids[j] == 0) continue;
                Sale storage t = sales[ids[j]];
                if (t.day + 30 <= block.timestamp / 1 days || t.payer == lender) continue;
                if (s.payer == t.payer) {
                    if (j < i) firstPayer = false;
                    else byPayer = FHE.add(byPayer, t.net);
                }
                if (s.day == t.day) {
                    if (j < i) firstDay = false;
                    else byDay = FHE.add(byDay, t.net);
                }
            }
            if (firstPayer) {
                payers = FHE.add(payers, FHE.asEuint64(FHE.gt(byPayer, uint64(0))));
                largest = FHE.max(largest, byPayer);
            }
            if (firstDay) activeDays = FHE.add(activeDays, FHE.asEuint64(FHE.gt(byDay, uint64(0))));
        }
        // Illustrative policy only. At least two trading days, no more than
        // 40% refunded, and no payer supplies over 80% of net receipts.
        ebool ok = FHE.and(FHE.ge(activeDays, uint64(2)), FHE.ge(FHE.mul(net, uint64(5)), FHE.mul(gross, uint64(3))));
        ok = FHE.and(ok, FHE.le(FHE.mul(largest, uint64(5)), FHE.mul(net, uint64(4))));
        euint64 basis = FHE.select(ok, net, FHE.asEuint64(0));
        FHE.allowThis(basis);
        FHE.allowThis(payers);
        prepared[merchant][lender] = Assessment(_stamp(merchant), basis, payers);
    }
}

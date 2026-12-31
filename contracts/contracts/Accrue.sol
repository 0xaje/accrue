// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title Accrue — confidential revenue-based credit on BNB Chain
/// @notice Merchants are paid in an ERC-7984 confidential stablecoin through Accrue. Accrue keeps an encrypted
///         rolling revenue figure, lets lenders underwrite advances against it without ever seeing it, and repays
///         each advance from a share of every later sale — all computed on ciphertexts with Zama FHEVM.
/// @dev Privacy model (see docs/PRIVACY.md):
///      - Encrypted: every payment amount, rolling and lifetime revenue, requested amount, principal, amount owed,
///        repayment escrow, lender liquidity.
///      - Public: addresses, timing, payer counts, offer terms, loan status, and one bit per decision
///        (approved / repaid / milestone reached), each revealed through a KMS-signed public decryption.
///      - The lender never receives per-sale repayments: they accumulate in escrow and are claimable only once the
///        loan is settled or defaulted, so repayment flows cannot be used to reconstruct revenue.
contract Accrue is ZamaMultiChainConfig, ReentrancyGuard {
    // ───────────────────────────── Types ─────────────────────────────

    uint256 public constant VERSION = 2;

    enum LoanStatus {
        None,
        Pending, // disbursed (or zeroed) under encryption, awaiting public reveal of the decision bit
        Active, // approved and repaying
        Rejected, // decision bit revealed false; nothing was disbursed
        Repaid, // owed reached zero, proven by public decryption
        Defaulted // term elapsed without full repayment, closed by the lender
    }

    struct Merchant {
        bool registered;
        string name;
        uint32 payerCount; // public lifetime submitters, including zero transfers
        euint64 fundedPayers; // lifetime distinct wallets with positive movement
        uint64 paymentCount;
        uint64 lastDay;
        uint64 completedLoans;
        uint256 activeLoanId; // 0 = none
        uint64 lastApplicationAt;
        euint64 rolling; // encrypted revenue over the last `windowDays`
        euint64 lifetime; // encrypted revenue since registration
    }

    struct Bucket {
        uint64 day;
        euint64 amount;
    }

    struct Offer {
        address lender;
        bool active;
        uint16 advanceBps; // max advance as a share of rolling revenue (10_000 = 1x)
        uint16 repayBps; // share of each sale that repays the advance
        uint16 feeBps; // flat fee on principal (800 = 8%)
        uint32 minPayers; // distinct funded wallets required, checked privately
        uint32 termDays; // after this, the lender may mark an unpaid loan defaulted
        uint64 minRevenue; // rolling revenue threshold, in token base units (checked under encryption)
        uint64 maxAdvance; // absolute cap per advance, in token base units
        string label;
        euint64 liquidity; // encrypted funds available to lend
    }

    struct Loan {
        address merchant;
        uint256 offerId;
        LoanStatus status;
        uint64 openedAt;
        bool lenderClaimed;
        euint64 requested;
        euint64 principal;
        euint64 owed;
        euint64 escrow; // repayments held for the lender until settlement
        ebool approved; // publicly decryptable decision bit
        ebool settled; // publicly decryptable "owed == 0" bit (latest check)
        ebool milestone; // publicly decryptable "repaid >= pct of owed" bit (latest check)
        uint16 milestonePct;
        uint16 milestonesReached; // bitmask: 1 = 25%, 2 = 50%, 4 = 75%
    }

    // ───────────────────────────── Storage ─────────────────────────────

    uint64 public constant BPS = 10_000;
    uint8 public constant MAX_AUDITORS = 5;

    IERC7984 public immutable token;
    uint64 public immutable dayLength;
    uint32 public immutable windowDays;
    uint64 public immutable applicationCooldown;

    mapping(address => mapping(address => ebool)) private _funded;
    mapping(address => Merchant) private _merchants;
    mapping(address => mapping(uint256 => Bucket)) private _buckets;
    mapping(address => mapping(address => bool)) public hasPaid;
    mapping(address => address[]) private _auditors;
    struct Snapshot { euint64 rolling; uint64 at; }
    mapping(address => mapping(address => Snapshot)) public auditorSnapshot;
    mapping(address => euint64) public pendingPayout;
    address[] private _merchantList;

    Offer[] private _offers; // id = index + 1
    Loan[] private _loans; // id = index + 1
    mapping(address => uint256[]) private _merchantLoans;
    mapping(address => uint256[]) private _lenderOffers;

    /// @notice A selective-disclosure proof: "30-day revenue >= threshold", answered as one public bit.
    struct RevenueProof {
        address merchant;
        address audience; // who asked for it (landlord, supplier, grant officer); informational
        uint64 threshold; // public, in token base units
        uint64 createdAt;
        bool revealed;
        bool result;
        string purpose;
        ebool answer; // publicly decryptable
    }

    RevenueProof[] private _proofs; // id = index + 1
    mapping(address => uint256[]) private _merchantProofs;

    /// @notice One stored record per payment, so history never depends on how long an RPC keeps event logs.
    /// @dev Packs into one slot plus the amount handle. The amount handle is the same one emitted in
    ///      PaymentReceived: only the merchant and that payer are on its ACL.
    struct PaymentRecord {
        address payer;
        uint40 at; // block timestamp
        uint48 blockNumber;
        bool firstTime;
        euint64 amount;
    }

    mapping(address => PaymentRecord[]) internal _payments; // payment number n = index n - 1
    uint64[] private _activityBlocks; // every block in which Accrue changed state, oldest first, no repeats

    // ───────────────────────────── Events ─────────────────────────────

    event MerchantRegistered(address indexed merchant, string name);
    event PaymentReceived(
        address indexed merchant,
        address indexed payer,
        uint64 indexed paymentIndex,
        euint64 amount,
        bool firstTimePayer
    );
    event AuditorGranted(address indexed merchant, address indexed auditor);
    event AuditorRevoked(address indexed merchant, address indexed auditor);
    event OfferCreated(uint256 indexed offerId, address indexed lender, string label);
    event OfferFunded(uint256 indexed offerId, euint64 amount);
    event OfferWithdrawn(uint256 indexed offerId, euint64 amount);
    event OfferStatusChanged(uint256 indexed offerId, bool active);
    event AdvanceRequested(uint256 indexed loanId, address indexed merchant, uint256 indexed offerId, ebool approved);
    event DecisionRevealed(uint256 indexed loanId, bool approved);
    event RepaymentAccrued(uint256 indexed loanId, euint64 amount);
    event SettlementRequested(uint256 indexed loanId, ebool settled);
    event LoanRepaid(uint256 indexed loanId, address indexed merchant);
    event MilestoneRequested(uint256 indexed loanId, uint16 pct, ebool reached);
    event MilestoneRevealed(uint256 indexed loanId, uint16 pct, bool reached);
    event LoanDefaulted(uint256 indexed loanId);
    event ProofRequested(uint256 indexed proofId, address indexed merchant, address indexed audience, uint64 threshold, string purpose);
    event ProofRevealed(uint256 indexed proofId, address indexed merchant, bool result);
    event RepaymentsClaimed(uint256 indexed loanId, address indexed lender, euint64 amount);

    // ───────────────────────────── Errors ─────────────────────────────

    error AlreadyRegistered();
    error NotRegistered();
    error EmptyName();
    error SelfPayment();
    error LenderCannotPayBorrower();
    error InvalidTerms();
    error UnknownOffer();
    error UnknownLoan();
    error NotLender();
    error NotMerchant();
    error OfferInactive();
    error LoanOutstanding();
    error MissingSettlement();
    error CooldownActive(uint64 availableAt);
    error WrongStatus(LoanStatus status);
    error TermNotOver(uint64 endsAt);
    error AlreadyClaimed();
    error InvalidMilestone();
    error UnknownProof();
    error AlreadyRevealed();
    error TooManyAuditors();
    error UnauthorizedHandle();
    error UnknownPayment();

    constructor(IERC7984 token_, uint64 dayLength_, uint32 windowDays_, uint64 applicationCooldown_) {
        if (dayLength_ == 0 || windowDays_ == 0 || windowDays_ > 90) revert InvalidTerms();
        token = token_;
        dayLength = dayLength_;
        windowDays = windowDays_;
        applicationCooldown = applicationCooldown_;
    }

    // ───────────────────────────── Merchants ─────────────────────────────

    /// @notice Register the caller as a merchant that accepts confidential payments through Accrue.
    function registerMerchant(string calldata name) external {
        Merchant storage m = _merchants[msg.sender];
        if (m.registered) revert AlreadyRegistered();
        if (bytes(name).length == 0 || bytes(name).length > 64) revert EmptyName();
        m.registered = true;
        m.name = name;
        m.lastDay = _today();
        m.rolling = FHE.asEuint64(0);
        m.lifetime = FHE.asEuint64(0);
        _shareRevenue(msg.sender, m);
        _merchantList.push(msg.sender);
        _touch();
        emit MerchantRegistered(msg.sender, name);
    }

    /// @notice Pay a merchant. The caller must have made Accrue an operator on the confidential token.
    /// @dev The amount stays encrypted end to end. If the payer's balance is insufficient, ERC-7984 moves an
    ///      encrypted zero; Accrue only ever books the amount that actually moved.
    function pay(address merchant, externalEuint64 encAmount, bytes calldata inputProof) public virtual nonReentrant {
        Merchant storage m = _merchants[merchant];
        if (!m.registered) revert NotRegistered();
        if (msg.sender == merchant) revert SelfPayment();
        uint256 loanId = m.activeLoanId;
        if (loanId != 0 && msg.sender == _offers[_loans[loanId - 1].offerId - 1].lender) {
            revert LenderCannotPayBorrower();
        }

        euint64 requested = FHE.fromExternal(encAmount, inputProof);
        FHE.allowTransient(requested, address(token));
        euint64 moved = token.confidentialTransferFrom(msg.sender, address(this), requested);

        _bookRevenue(merchant, m, moved);
        // A zero transfer may create a receipt but cannot qualify a wallet.
        ebool beforePaid = _funded[merchant][msg.sender];
        ebool positive = FHE.gt(moved, uint64(0));
        ebool firstPositive = FHE.and(positive, FHE.not(beforePaid));
        ebool nowPaid = FHE.or(beforePaid, positive);
        _funded[merchant][msg.sender] = nowPaid;
        FHE.allowThis(nowPaid);
        m.fundedPayers = FHE.add(m.fundedPayers, FHE.asEuint64(firstPositive));
        FHE.allowThis(m.fundedPayers);

        euint64 toMerchant = moved;
        if (loanId != 0) {
            Loan storage loan = _loans[loanId - 1];
            if (loan.status == LoanStatus.Pending || loan.status == LoanStatus.Active) {
                Offer storage o = _offers[loan.offerId - 1];
                euint64 share = FHE.mulDiv(moved, uint64(o.repayBps), BPS);
                euint64 repay = FHE.min(share, loan.owed);
                loan.owed = FHE.sub(loan.owed, repay);
                loan.escrow = FHE.add(loan.escrow, repay);
                toMerchant = FHE.sub(moved, repay);
                _shareLoan(loan, o.lender);
                emit RepaymentAccrued(loanId, repay);
            }
        }

        FHE.allowTransient(toMerchant, address(token));
        euint64 delivered = token.confidentialTransfer(merchant, toMerchant);
        // Keep any undelivered net proceeds as a merchant-only liability.
        _credit(merchant, FHE.sub(toMerchant, delivered));

        bool first = !hasPaid[merchant][msg.sender];
        if (first) {
            hasPaid[merchant][msg.sender] = true;
            m.payerCount += 1;
        }
        m.paymentCount += 1;

        FHE.allowThis(moved);
        FHE.allow(moved, merchant);
        FHE.allow(moved, msg.sender);
        _payments[merchant].push(
            PaymentRecord({
                payer: msg.sender,
                at: uint40(block.timestamp),
                blockNumber: uint48(block.number),
                firstTime: first,
                amount: moved
            })
        );
        _touch();
        emit PaymentReceived(merchant, msg.sender, m.paymentCount, moved, first);
    }

    /// @notice Disclose a single rolling total. Older snapshot grants are permanent.
    function grantAuditor(address auditor) external {
        Merchant storage m = _requireMerchant(msg.sender);
        address[] storage list = _auditors[msg.sender];
        if (auditor == address(0) || auditor == msg.sender) revert InvalidTerms();
        bool listed;
        for (uint256 i; i < list.length; ++i) if (list[i] == auditor) listed = true;
        if (!listed) {
            if (list.length >= MAX_AUDITORS) revert TooManyAuditors();
            list.push(auditor);
        }
        _advance(msg.sender, m);
        _shareRevenue(msg.sender, m);
        // Rolling and lifetime can share a handle when their inputs coincide.
        // Grant a dedicated output only, never the original accumulator.
        euint64 snapshot = FHE.add(m.rolling, uint64(0));
        FHE.allowThis(snapshot);
        FHE.allow(snapshot, msg.sender);
        FHE.allow(snapshot, auditor);
        auditorSnapshot[msg.sender][auditor] = Snapshot(snapshot, uint64(block.timestamp));
        _touch();
        emit AuditorGranted(msg.sender, auditor);
    }

    function revokeAuditor(address auditor) external {
        _requireMerchant(msg.sender);
        address[] storage list = _auditors[msg.sender];
        for (uint256 i; i < list.length; ++i) {
            if (list[i] == auditor) {
                list[i] = list[list.length - 1];
                list.pop();
                _touch();
                emit AuditorRevoked(msg.sender, auditor);
                return;
            }
        }
    }

    /// @notice Roll the merchant's revenue window forward to today (anyone may call; also runs on every payment).
    function refreshRevenue(address merchant) external {
        Merchant storage m = _requireMerchant(merchant);
        _advance(merchant, m);
        _shareRevenue(merchant, m);
    }

    // ───────────────────────────── Lenders ─────────────────────────────

    function createOffer(
        string calldata label,
        uint16 advanceBps,
        uint16 repayBps,
        uint16 feeBps,
        uint32 minPayers,
        uint32 termDays,
        uint64 minRevenue,
        uint64 maxAdvance
    ) external returns (uint256 offerId) {
        if (
            advanceBps == 0 ||
            advanceBps > 20_000 ||
            repayBps < 100 ||
            repayBps > 5_000 ||
            feeBps > 5_000 ||
            termDays == 0 ||
            maxAdvance == 0 || maxAdvance > type(uint64).max / 2 ||
            bytes(label).length > 64
        ) revert InvalidTerms();
        Offer storage o = _offers.push();
        o.lender = msg.sender;
        o.active = true;
        o.advanceBps = advanceBps;
        o.repayBps = repayBps;
        o.feeBps = feeBps;
        o.minPayers = minPayers;
        o.termDays = termDays;
        o.minRevenue = minRevenue;
        o.maxAdvance = maxAdvance;
        o.label = label;
        o.liquidity = FHE.asEuint64(0);
        FHE.allowThis(o.liquidity);
        FHE.allow(o.liquidity, msg.sender);
        offerId = _offers.length;
        _lenderOffers[msg.sender].push(offerId);
        _touch();
        emit OfferCreated(offerId, msg.sender, label);
    }

    /// @notice Add encrypted liquidity to an offer. The lender must have made Accrue an operator on the token.
    function fundOffer(uint256 offerId, externalEuint64 encAmount, bytes calldata inputProof) external nonReentrant {
        Offer storage o = _requireOwnOffer(offerId);
        euint64 requested = FHE.fromExternal(encAmount, inputProof);
        FHE.allowTransient(requested, address(token));
        euint64 moved = token.confidentialTransferFrom(msg.sender, address(this), requested);
        o.liquidity = FHE.add(o.liquidity, moved);
        FHE.allowThis(o.liquidity);
        FHE.allow(o.liquidity, msg.sender);
        FHE.allowThis(moved);
        FHE.allow(moved, msg.sender);
        _touch();
        emit OfferFunded(offerId, moved);
    }

    /// @notice Withdraw up to `encAmount` of unused liquidity (capped at what is available, under encryption).
    function withdrawLiquidity(uint256 offerId, externalEuint64 encAmount, bytes calldata inputProof)
        external
        nonReentrant
    {
        Offer storage o = _requireOwnOffer(offerId);
        euint64 requested = FHE.fromExternal(encAmount, inputProof);
        euint64 amount = FHE.min(requested, o.liquidity);
        FHE.allowTransient(amount, address(token));
        euint64 sent = token.confidentialTransfer(msg.sender, amount);
        o.liquidity = FHE.sub(o.liquidity, sent); // only what actually left the contract
        FHE.allowThis(o.liquidity);
        FHE.allow(o.liquidity, msg.sender);
        FHE.allowThis(sent);
        FHE.allow(sent, msg.sender);
        _touch();
        emit OfferWithdrawn(offerId, sent);
    }

    function setOfferActive(uint256 offerId, bool active) external {
        Offer storage o = _requireOwnOffer(offerId);
        o.active = active;
        _touch();
        emit OfferStatusChanged(offerId, active);
    }

    // ───────────────────────────── Advances ─────────────────────────────

    /// @notice Request an encrypted advance against an offer.
    /// @dev Eligibility (rolling revenue >= minRevenue), the limit (rolling * advanceBps, capped) and available
    ///      liquidity are all checked on ciphertexts. If any check fails, an encrypted zero is disbursed and the
    ///      public decision bit resolves to false. Nothing about revenue is revealed beyond that bit.
    function requestAdvance(uint256 offerId, externalEuint64 encAmount, bytes calldata inputProof)
        external
        nonReentrant
        returns (uint256 loanId)
    {
        Merchant storage m = _requireMerchant(msg.sender);
        if (offerId == 0 || offerId > _offers.length) revert UnknownOffer();
        Offer storage o = _offers[offerId - 1];
        if (!o.active) revert OfferInactive();
        if (o.lender == msg.sender) revert SelfPayment();
        if (m.activeLoanId != 0) revert LoanOutstanding();
        uint64 nextAllowed = m.lastApplicationAt == 0 ? 0 : m.lastApplicationAt + applicationCooldown;
        if (block.timestamp < nextAllowed) revert CooldownActive(nextAllowed);
        m.lastApplicationAt = uint64(block.timestamp);

        _advance(msg.sender, m);
        // _advance may replace the rolling-revenue handle (old sales expiring); grant access to the new one,
        // or every later payment to this merchant would revert.
        _shareRevenue(msg.sender, m);

        euint64 requested = FHE.fromExternal(encAmount, inputProof);
        (euint64 basis, euint64 qualified) = _creditProfile(m, o);
        euint64 limit = _advanceLimit(basis, o);
        ebool ok = FHE.and(
            FHE.and(FHE.ge(basis, o.minRevenue), FHE.le(requested, limit)),
            FHE.and(FHE.le(requested, o.liquidity), FHE.gt(requested, uint64(0)))
        );
        ok = FHE.and(ok, FHE.ge(qualified, uint64(o.minPayers)));
        euint64 principal = FHE.select(ok, requested, FHE.asEuint64(0));
        FHE.allowTransient(principal, address(token));
        euint64 sent = token.confidentialTransfer(msg.sender, principal);
        o.liquidity = FHE.sub(o.liquidity, sent); // only what actually left the contract
        FHE.allowThis(o.liquidity);
        FHE.allow(o.liquidity, o.lender);

        Loan storage loan = _loans.push();
        loanId = _loans.length;
        loan.merchant = msg.sender;
        loan.offerId = offerId;
        loan.status = LoanStatus.Pending;
        loan.openedAt = uint64(block.timestamp);
        loan.requested = requested;
        loan.principal = sent;
        loan.owed = FHE.mulDiv(sent, uint64(BPS + o.feeBps), BPS);
        loan.escrow = FHE.asEuint64(0);
        loan.approved = FHE.makePubliclyDecryptable(FHE.and(ok, FHE.eq(sent, requested)));
        FHE.allowThis(loan.approved);
        _shareLoan(loan, o.lender);

        m.activeLoanId = loanId;
        _merchantLoans[msg.sender].push(loanId);
        _touch();
        emit AdvanceRequested(loanId, msg.sender, offerId, loan.approved);
    }

    /// @notice Publish the decision bit, proven by the Zama KMS public-decryption signatures. Anyone may call.
    function revealDecision(uint256 loanId, bool approved, bytes calldata decryptionProof) external {
        Loan storage loan = _requireLoan(loanId);
        if (loan.status != LoanStatus.Pending) revert WrongStatus(loan.status);
        _verify(ebool.unwrap(loan.approved), abi.encode(approved), decryptionProof);
        if (approved) {
            loan.status = LoanStatus.Active;
        } else {
            loan.status = LoanStatus.Rejected;
            _merchants[loan.merchant].activeLoanId = 0;
        }
        _touch();
        emit DecisionRevealed(loanId, approved);
    }

    /// @notice Merchant repays early from their own confidential balance (Accrue must be an operator).
    function repayEarly(uint256 loanId, externalEuint64 encAmount, bytes calldata inputProof) external nonReentrant {
        Loan storage loan = _requireLoan(loanId);
        if (loan.merchant != msg.sender) revert NotMerchant();
        if (loan.status != LoanStatus.Active && loan.status != LoanStatus.Pending) revert WrongStatus(loan.status);
        euint64 requested = FHE.fromExternal(encAmount, inputProof);
        euint64 capped = FHE.min(requested, loan.owed);
        FHE.allowTransient(capped, address(token));
        euint64 moved = token.confidentialTransferFrom(msg.sender, address(this), capped);
        loan.owed = FHE.sub(loan.owed, moved);
        loan.escrow = FHE.add(loan.escrow, moved);
        _shareLoan(loan, _offers[loan.offerId - 1].lender);
        _touch();
        emit RepaymentAccrued(loanId, moved);
    }

    /// @notice Compute the encrypted "owed == 0" bit and make it publicly decryptable. Anyone may call.
    function requestSettlement(uint256 loanId) external {
        Loan storage loan = _requireLoan(loanId);
        if (loan.status != LoanStatus.Active) revert WrongStatus(loan.status);
        if (ebool.unwrap(loan.settled) != bytes32(0)) return;
        loan.settled = FHE.makePubliclyDecryptable(FHE.eq(loan.owed, uint64(0)));
        FHE.allowThis(loan.settled);
        _touch();
        emit SettlementRequested(loanId, loan.settled);
    }

    /// @notice Close the loan as repaid once the settlement bit is proven true. Anyone may call.
    function finalizeSettlement(uint256 loanId, bool repaid, bytes calldata decryptionProof) external {
        Loan storage loan = _requireLoan(loanId);
        if (loan.status != LoanStatus.Active) revert WrongStatus(loan.status);
        _verify(ebool.unwrap(loan.settled), abi.encode(repaid), decryptionProof);
        if (!repaid) return;
        loan.status = LoanStatus.Repaid;
        Merchant storage m = _merchants[loan.merchant];
        m.activeLoanId = 0;
        m.completedLoans += 1;
        _touch();
        emit LoanRepaid(loanId, loan.merchant);
    }

    /// @notice Lender asks whether at least 25%, 50% or 75% of the amount owed has been repaid (one bit, public).
    function requestMilestone(uint256 loanId, uint16 pct) external {
        Loan storage loan = _requireLoan(loanId);
        Offer storage o = _offers[loan.offerId - 1];
        if (msg.sender != o.lender) revert NotLender();
        if (loan.status != LoanStatus.Active) revert WrongStatus(loan.status);
        uint16 bit = _milestoneBit(pct);
        if (loan.milestonesReached & bit != 0) revert InvalidMilestone();
        // escrow >= ceil(total * pct / BPS), without two independent floors.
        euint64 total = FHE.add(loan.escrow, loan.owed);
        ebool reached = FHE.le(loan.owed, FHE.mulDiv(total, uint64(BPS - pct), BPS));
        loan.milestone = FHE.makePubliclyDecryptable(reached);
        loan.milestonePct = pct;
        FHE.allowThis(loan.milestone);
        _touch();
        emit MilestoneRequested(loanId, pct, loan.milestone);
    }

    function revealMilestone(uint256 loanId, bool reached, bytes calldata decryptionProof) external {
        Loan storage loan = _requireLoan(loanId);
        if (loan.milestonePct == 0) revert InvalidMilestone();
        _verify(ebool.unwrap(loan.milestone), abi.encode(reached), decryptionProof);
        uint16 pct = loan.milestonePct;
        if (reached) loan.milestonesReached |= _milestoneBit(pct);
        loan.milestonePct = 0;
        _touch();
        emit MilestoneRevealed(loanId, pct, reached);
    }

    /// @notice After the term, the lender may close an unpaid loan as defaulted and claim the escrow so far.
    function markDefault(uint256 loanId, bytes calldata decryptionProof) external {
        Loan storage loan = _requireLoan(loanId);
        Offer storage o = _offers[loan.offerId - 1];
        if (msg.sender != o.lender) revert NotLender();
        if (loan.status != LoanStatus.Active) revert WrongStatus(loan.status);
        uint64 endsAt = loan.openedAt + uint64(o.termDays) * dayLength;
        if (block.timestamp < endsAt) revert TermNotOver(endsAt);
        if (ebool.unwrap(loan.settled) == bytes32(0)) revert MissingSettlement();
        _verify(ebool.unwrap(loan.settled), abi.encode(false), decryptionProof);
        loan.status = LoanStatus.Defaulted;
        _merchants[loan.merchant].activeLoanId = 0;
        _touch();
        _onDefault(loan.merchant);
        emit LoanDefaulted(loanId);
    }

    /// @notice Lender collects the repayment escrow once the loan is repaid or defaulted.
    function claimRepayments(uint256 loanId) external nonReentrant {
        Loan storage loan = _requireLoan(loanId);
        Offer storage o = _offers[loan.offerId - 1];
        if (!_canCollect(o.lender)) revert NotLender();
        if (loan.status != LoanStatus.Repaid && loan.status != LoanStatus.Defaulted) revert WrongStatus(loan.status);
        if (loan.lenderClaimed) revert AlreadyClaimed();
        loan.lenderClaimed = true;
        euint64 amount = loan.escrow;
        FHE.allowTransient(amount, address(token));
        euint64 sent = token.confidentialTransfer(o.lender, amount);
        loan.escrow = FHE.sub(amount, sent); // rule 4: record only what moved (zero in practice)
        _credit(o.lender, loan.escrow);
        loan.escrow = FHE.asEuint64(0);
        FHE.allowThis(loan.escrow);
        FHE.allow(loan.escrow, loan.merchant);
        FHE.allowThis(sent);
        FHE.allow(sent, o.lender);
        _touch();
        _recordClaim(loanId, sent);
        emit RepaymentsClaimed(loanId, o.lender, sent);
    }

    // ───────────────────────────── Revenue proofs ─────────────────────────────

    /// @notice Merchant proves "my 30-day revenue is at least `threshold`" without revealing the figure.
    /// @dev Only the merchant can create a proof about themselves, so nobody else can probe their revenue.
    function proveRevenueAtLeast(uint64 threshold, address audience, string calldata purpose) external returns (uint256 proofId) {
        Merchant storage m = _requireMerchant(msg.sender);
        if (bytes(purpose).length > 80) revert InvalidTerms();
        _advance(msg.sender, m);
        _shareRevenue(msg.sender, m);
        RevenueProof storage p = _proofs.push();
        p.merchant = msg.sender;
        p.audience = audience;
        p.threshold = threshold;
        p.createdAt = uint64(block.timestamp);
        p.purpose = purpose;
        p.answer = FHE.makePubliclyDecryptable(FHE.ge(m.rolling, threshold));
        FHE.allowThis(p.answer);
        proofId = _proofs.length;
        _merchantProofs[msg.sender].push(proofId);
        _touch();
        emit ProofRequested(proofId, msg.sender, audience, threshold, purpose);
    }

    /// @notice Publish the proof's answer with the Zama KMS signatures. Anyone may call; it runs once.
    function revealProof(uint256 proofId, bool result, bytes calldata decryptionProof) external {
        if (proofId == 0 || proofId > _proofs.length) revert UnknownProof();
        RevenueProof storage p = _proofs[proofId - 1];
        if (p.revealed) revert AlreadyRevealed();
        _verify(ebool.unwrap(p.answer), abi.encode(result), decryptionProof);
        p.revealed = true;
        p.result = result;
        _touch();
        emit ProofRevealed(proofId, p.merchant, result);
    }

    function _credit(address account, euint64 amount) internal {
        euint64 credit = FHE.add(pendingPayout[account], amount);
        pendingPayout[account] = credit;
        FHE.allowThis(credit);
        FHE.allow(credit, account);
    }

    /// @notice Retry any net proceeds that the token did not deliver.
    function retryPayout() external nonReentrant {
        euint64 amount = pendingPayout[msg.sender];
        if (!FHE.isInitialized(amount)) revert InvalidTerms();
        FHE.allowTransient(amount, address(token));
        euint64 sent = token.confidentialTransfer(msg.sender, amount);
        euint64 remaining = FHE.sub(amount, sent);
        pendingPayout[msg.sender] = remaining;
        FHE.allowThis(remaining);
        FHE.allow(remaining, msg.sender);
        _touch();
    }

    function proofCount() external view returns (uint256) {
        return _proofs.length;
    }

    function proofsOf(address merchant) external view returns (uint256[] memory) {
        return _merchantProofs[merchant];
    }

    function proofInfo(uint256 proofId)
        external
        view
        returns (
            address merchant,
            address audience,
            uint64 threshold,
            uint64 createdAt,
            bool revealed,
            bool result,
            string memory purpose,
            ebool answer
        )
    {
        if (proofId == 0 || proofId > _proofs.length) revert UnknownProof();
        RevenueProof storage p = _proofs[proofId - 1];
        return (p.merchant, p.audience, p.threshold, p.createdAt, p.revealed, p.result, p.purpose, p.answer);
    }

    // ───────────────────────────── Views ─────────────────────────────

    function merchantInfo(address merchant)
        external
        view
        returns (
            bool registered,
            string memory name,
            uint32 payerCount,
            uint64 paymentCount,
            uint64 completedLoans,
            uint256 activeLoanId,
            uint64 lastApplicationAt
        )
    {
        Merchant storage m = _merchants[merchant];
        return (
            m.registered,
            m.name,
            m.payerCount,
            m.paymentCount,
            m.completedLoans,
            m.activeLoanId,
            m.lastApplicationAt
        );
    }

    /// @notice Encrypted revenue handles. Merchant-only accumulators. Auditors receive a separate snapshot.
    function revenueHandles(address merchant) external view returns (euint64 rolling, euint64 lifetime) {
        Merchant storage m = _merchants[merchant];
        return (m.rolling, m.lifetime);
    }

    /// @notice One payment record. `number` starts at 1, matching PaymentReceived.paymentIndex.
    function payment(address merchant, uint256 number) external view returns (PaymentRecord memory) {
        PaymentRecord[] storage list = _payments[merchant];
        if (number == 0 || number > list.length) revert UnknownPayment();
        return list[number - 1];
    }

    /// @notice Up to `limit` payment records starting at payment number `fromNumber` (1-based), oldest first.
    function paymentsOf(address merchant, uint256 fromNumber, uint256 limit) external view returns (PaymentRecord[] memory out) {
        PaymentRecord[] storage list = _payments[merchant];
        if (fromNumber == 0) fromNumber = 1;
        if (fromNumber > list.length) return new PaymentRecord[](0);
        uint256 n = list.length - fromNumber + 1;
        if (n > limit) n = limit;
        out = new PaymentRecord[](n);
        for (uint256 i; i < n; ++i) out[i] = list[fromNumber - 1 + i];
    }

    function activityCount() external view returns (uint256) {
        return _activityBlocks.length;
    }

    /// @notice Block numbers in which Accrue changed state, from position `from` (0-based), oldest first.
    function activityBlocks(uint256 from, uint256 limit) external view returns (uint64[] memory out) {
        if (from >= _activityBlocks.length) return new uint64[](0);
        uint256 n = _activityBlocks.length - from;
        if (n > limit) n = limit;
        out = new uint64[](n);
        for (uint256 i; i < n; ++i) out[i] = _activityBlocks[from + i];
    }

    function auditorsOf(address merchant) external view returns (address[] memory) {
        return _auditors[merchant];
    }

    function merchants() external view returns (address[] memory) {
        return _merchantList;
    }

    function offerCount() external view returns (uint256) {
        return _offers.length;
    }

    function offer(uint256 offerId)
        external
        view
        returns (
            address lender,
            bool active,
            uint16 advanceBps,
            uint16 repayBps,
            uint16 feeBps,
            uint32 minPayers,
            uint32 termDays,
            uint64 minRevenue,
            uint64 maxAdvance,
            string memory label
        )
    {
        if (offerId == 0 || offerId > _offers.length) revert UnknownOffer();
        Offer storage o = _offers[offerId - 1];
        return (
            o.lender,
            o.active,
            o.advanceBps,
            o.repayBps,
            o.feeBps,
            o.minPayers,
            o.termDays,
            o.minRevenue,
            o.maxAdvance,
            o.label
        );
    }

    /// @notice Encrypted liquidity handle. Only the lender can decrypt it.
    function offerLiquidity(uint256 offerId) external view returns (euint64) {
        if (offerId == 0 || offerId > _offers.length) revert UnknownOffer();
        return _offers[offerId - 1].liquidity;
    }

    function offersOf(address lender) external view returns (uint256[] memory) {
        return _lenderOffers[lender];
    }

    function loanCount() external view returns (uint256) {
        return _loans.length;
    }

    function loansOf(address merchant) external view returns (uint256[] memory) {
        return _merchantLoans[merchant];
    }

    function loanInfo(uint256 loanId)
        external
        view
        returns (
            address merchant,
            uint256 offerId,
            LoanStatus status,
            uint64 openedAt,
            bool lenderClaimed,
            uint16 milestonesReached,
            uint16 pendingMilestonePct
        )
    {
        Loan storage l = _requireLoanView(loanId);
        return (l.merchant, l.offerId, l.status, l.openedAt, l.lenderClaimed, l.milestonesReached, l.milestonePct);
    }

    /// @notice Encrypted loan handles. Merchant and lender can decrypt requested, principal and owed; only the
    ///         merchant can decrypt the escrow (so the lender cannot follow repayments sale by sale).
    function loanHandles(uint256 loanId)
        external
        view
        returns (
            euint64 requested,
            euint64 principal,
            euint64 owed,
            euint64 escrow,
            ebool approved,
            ebool settled,
            ebool milestone
        )
    {
        Loan storage l = _requireLoanView(loanId);
        return (l.requested, l.principal, l.owed, l.escrow, l.approved, l.settled, l.milestone);
    }

    // ───────────────────────────── Internals ─────────────────────────────

    function _advanceLimit(euint64 basis, Offer storage o) internal virtual returns (euint64) {
        return FHE.min(FHE.mulDiv(basis, uint64(o.advanceBps), BPS), o.maxAdvance);
    }

    function _creditProfile(Merchant storage m, Offer storage) internal virtual returns (euint64, euint64) {
        return (m.rolling, m.fundedPayers);
    }

    function _recordClaim(uint256, euint64) internal virtual {}

    function _onDefault(address) internal virtual {}

    function _canCollect(address lender) internal view virtual returns (bool) {
        return msg.sender == lender;
    }

    function _today() internal view returns (uint64) {
        return uint64(block.timestamp / dayLength);
    }

    /// @dev Expire revenue buckets older than the window. At most `windowDays` encrypted subtractions.
    function _advance(address merchant, Merchant storage m) internal {
        uint64 today = _today();
        if (today <= m.lastDay) return;
        if (today - m.lastDay >= windowDays) {
            m.rolling = FHE.asEuint64(0);
        } else {
            // Collect expired buckets, then sum them pairwise so the encrypted dependency depth grows with
            // log2(days) instead of days (FHEVM caps sequential HCU depth per transaction).
            euint64[] memory expired = new euint64[](today - m.lastDay);
            uint256 n;
            for (uint64 d = m.lastDay + 1; d <= today; ++d) {
                Bucket storage b = _buckets[merchant][d % windowDays];
                if (b.day + windowDays == d && FHE.isInitialized(b.amount)) expired[n++] = b.amount;
            }
            while (n > 1) {
                uint256 half = n / 2;
                for (uint256 i; i < half; ++i) expired[i] = FHE.add(expired[2 * i], expired[2 * i + 1]);
                if (n % 2 == 1) expired[half] = expired[n - 1];
                n = half + (n % 2);
            }
            if (n == 1) m.rolling = FHE.sub(m.rolling, expired[0]);
        }
        m.lastDay = today;
    }

    function _bookRevenue(address merchant, Merchant storage m, euint64 amount) internal {
        _advance(merchant, m);
        uint64 today = m.lastDay;
        Bucket storage b = _buckets[merchant][today % windowDays];
        if (b.day != today || !FHE.isInitialized(b.amount)) {
            b.day = today;
            b.amount = amount;
        } else {
            b.amount = FHE.add(b.amount, amount);
        }
        FHE.allowThis(b.amount);
        m.rolling = FHE.add(m.rolling, amount);
        m.lifetime = FHE.add(m.lifetime, amount);
        _shareRevenue(merchant, m);
    }

    function _shareRevenue(address merchant, Merchant storage m) internal {
        FHE.allowThis(m.rolling);
        FHE.allowThis(m.lifetime);
        FHE.allow(m.rolling, merchant);
        FHE.allow(m.lifetime, merchant);
    }

    function _shareLoan(Loan storage loan, address lender) internal {
        // Every debt mutation invalidates pending repayment checks.
        loan.settled = ebool.wrap(bytes32(0));
        FHE.allowThis(loan.requested);
        FHE.allowThis(loan.principal);
        FHE.allowThis(loan.owed);
        FHE.allowThis(loan.escrow);
        FHE.allow(loan.requested, loan.merchant);
        FHE.allow(loan.principal, loan.merchant);
        FHE.allow(loan.owed, loan.merchant);
        FHE.allow(loan.escrow, loan.merchant);
        FHE.allow(loan.principal, lender);
    }

    function _verify(bytes32 handle, bytes memory cleartext, bytes calldata proof) internal {
        if (handle == bytes32(0)) revert UnauthorizedHandle();
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = handle;
        FHE.checkSignatures(handles, cleartext, proof);
    }

    /// @dev Remember this block once, so the public feed can be rebuilt from block receipts at any time.
    function _touch() internal {
        uint256 n = _activityBlocks.length;
        if (n == 0 || _activityBlocks[n - 1] != block.number) _activityBlocks.push(uint64(block.number));
    }

    function _milestoneBit(uint16 pct) internal pure returns (uint16) {
        if (pct == 2_500) return 1;
        if (pct == 5_000) return 2;
        if (pct == 7_500) return 4;
        revert InvalidMilestone();
    }

    function _requireMerchant(address merchant) internal view returns (Merchant storage m) {
        m = _merchants[merchant];
        if (!m.registered) revert NotRegistered();
    }

    function _requireOwnOffer(uint256 offerId) internal view returns (Offer storage o) {
        if (offerId == 0 || offerId > _offers.length) revert UnknownOffer();
        o = _offers[offerId - 1];
        if (o.lender != msg.sender) revert NotLender();
    }

    function _requireLoan(uint256 loanId) internal view returns (Loan storage) {
        if (loanId == 0 || loanId > _loans.length) revert UnknownLoan();
        return _loans[loanId - 1];
    }

    function _requireLoanView(uint256 loanId) internal view returns (Loan storage) {
        if (loanId == 0 || loanId > _loans.length) revert UnknownLoan();
        return _loans[loanId - 1];
    }
}

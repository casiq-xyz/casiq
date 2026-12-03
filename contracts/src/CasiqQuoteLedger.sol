// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {CasiqMarginMath} from "./CasiqMarginMath.sol";

/// @title CasiqQuoteLedger
/// @notice A quote pair is committed before an agent takes work: two tasks (reward, data price, compute estimate), the task the
///         manager chose, and when. Real costs of the chosen task are then recorded against it as they happen, and settle()
///         closes the record with estimated net vs actual net and the component that cut the margin the most, computed here.
///
/// Money paths (payCost, payReward) forward the payment to its recipient inside the same call: the contract never holds a
/// balance between transactions. There is no owner, no admin, no fee, no pause and no upgrade.
///
/// Roles, and every power each one has:
///   manager   (the wallet that committed the pair) records costs, pays costs, records a reward received elsewhere, adds or
///             removes reporters, and settles at any time while the quote is open.
///   reporter  (added by the manager for one quote) records and pays cost lines for that quote. Nothing else.
///   provider  (any address that is paid or invoices) may co-sign a cost line; a co-signed line is marked as confirmed.
///   poster    (optional, named at commit) is the only address that may pay the reward through the contract. When no poster
///             is named, anyone but the manager may pay it (a manager paying itself is not a reward).
///   anyone    reads everything, submits cost lines signed by the manager or a reporter, and settles a quote whose settle
///             deadline has passed (this only closes the record; it moves no money).
/// Nobody can cancel, edit or delete a committed quote or a recorded line.
contract CasiqQuoteLedger {
    // ------------------------------------------------------------------ types

    struct Task {
        uint128 reward;
        uint128 dataCost;
        uint128 computeCost;
        bytes32 ref; // hash of the task's off-chain description (job id, URL, brief)
    }

    struct CostLine {
        uint256 quoteId;
        uint8 component; // 1 data, 2 compute, 3 other
        address provider;
        uint256 amount;
        bytes32 evidence; // hash of the invoice, receipt or usage record
        bytes32 salt; // makes two identical lines from the same provider distinct
    }

    struct Quote {
        address manager;
        uint40 committedAt;
        uint40 settleBy;
        uint8 chosen; // 0 = task A, 1 = task B
        uint8 status; // 1 open, 2 settled
        address asset; // address(0) = ETH, else an ERC-20
        uint40 settledAt;
        uint32 lines;
        address poster; // address(0) = anyone may pay the reward
        Task a;
        Task b;
        uint128 rewardGot;
        uint128 actualData;
        uint128 actualCompute;
        uint128 actualOther;
        int256 actualNet;
        uint8 cut; // CasiqMarginMath.CUT_* at settlement
        uint8 largest; // CasiqMarginMath component at settlement
    }

    // ------------------------------------------------------------------ constants

    uint8 public constant OPEN = 1;
    uint8 public constant SETTLED = 2;

    /// Line kinds, in the CostRecorded / RewardRecorded events.
    uint8 public constant PAID = 1; // paid through this contract in the same transaction
    uint8 public constant SIGNED = 2; // signed by the manager or a reporter, not co-signed by the provider
    uint8 public constant CONFIRMED = 3; // signed by the manager or a reporter and co-signed by the provider
    uint8 public constant DECLARED = 4; // reward received elsewhere, declared by the manager

    uint32 public constant MIN_WINDOW = 1 hours;
    uint32 public constant MAX_WINDOW = 180 days;

    bytes32 public constant COST_LINE_TYPEHASH =
        keccak256("CostLine(uint256 quoteId,uint8 component,address provider,uint256 amount,bytes32 evidence,bytes32 salt)");
    bytes32 private constant DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
    bytes32 private constant NAME_HASH = keccak256("CasiqQuoteLedger");
    bytes32 private constant VERSION_HASH = keccak256("1");
    uint256 private constant HALF_N = 0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0;

    // ------------------------------------------------------------------ storage

    uint256 public quoteCount;
    mapping(uint256 => Quote) private _quotes;
    mapping(uint256 => mapping(address => bool)) public isReporter;
    /// EIP-712 digests of signed cost lines already recorded (no replay).
    mapping(bytes32 => bool) public usedLine;
    uint256 private _lock = 1;

    uint256 private immutable _chainId;
    bytes32 private immutable _domain;

    // ------------------------------------------------------------------ events

    event QuoteCommitted(
        uint256 indexed id,
        address indexed manager,
        address asset,
        address poster,
        bytes32 quoteHash,
        uint8 chosen,
        int256 netA,
        int256 netB,
        uint40 settleBy
    );
    event ReporterSet(uint256 indexed id, address indexed reporter, bool allowed);
    event CostRecorded(
        uint256 indexed id,
        uint32 indexed line,
        uint8 component,
        uint8 kind,
        address provider,
        uint256 amount,
        bytes32 evidence,
        address signer,
        address submittedBy
    );
    event RewardRecorded(uint256 indexed id, uint32 indexed line, uint8 kind, address payer, uint256 amount, bytes32 evidence);
    event QuoteSettled(uint256 indexed id, int256 estimatedNet, int256 actualNet, uint8 cut, uint256 cutAmount, uint8 largest, address settledBy);

    // ------------------------------------------------------------------ errors

    error NoQuote();
    error NotOpen();
    error NotManager();
    error NotManagerOrReporter();
    error NotPoster();
    error BadChoice();
    error BadWindow();
    error BadAsset();
    error BadComponent();
    error BadProvider();
    error ZeroAmount();
    error AmountTooLarge();
    error WrongValue();
    error TooEarly();
    error BadSignature();
    error LineUsed();
    error TransferFailed();
    error ReceivedMismatch();
    error Reentered();

    modifier nonReentrant() {
        if (_lock != 1) revert Reentered();
        _lock = 2;
        _;
        _lock = 1;
    }

    constructor() {
        _chainId = block.chainid;
        _domain = _buildDomain();
    }

    // ------------------------------------------------------------------ commit

    /// @notice Commit a quote pair and the chosen task. Nothing about it can be changed afterwards.
    /// @param asset address(0) for ETH, or an ERC-20 contract the quote is denominated and paid in.
    /// @param poster the only address allowed to pay the reward through the contract, or address(0) for anyone.
    /// @param settleWindow seconds after which anyone may settle (close) the record; 1 hour to 180 days.
    function commitPair(address asset, address poster, Task calldata a, Task calldata b, uint8 chosen, uint32 settleWindow)
        external
        returns (uint256 id)
    {
        if (chosen > 1) revert BadChoice();
        if (settleWindow < MIN_WINDOW || settleWindow > MAX_WINDOW) revert BadWindow();
        if (asset != address(0) && asset.code.length == 0) revert BadAsset();
        id = ++quoteCount;
        Quote storage q = _quotes[id];
        q.manager = msg.sender;
        q.committedAt = uint40(block.timestamp);
        q.settleBy = uint40(block.timestamp + settleWindow);
        q.chosen = chosen;
        q.status = OPEN;
        q.asset = asset;
        q.poster = poster;
        q.a = a;
        q.b = b;
        (int256 netA, int256 netB,,) =
            CasiqMarginMath.compare(a.reward, a.dataCost, a.computeCost, b.reward, b.dataCost, b.computeCost);
        bytes32 h = keccak256(abi.encode(block.chainid, address(this), id, msg.sender, asset, poster, a, b, chosen));
        emit QuoteCommitted(id, msg.sender, asset, poster, h, chosen, netA, netB, q.settleBy);
    }

    // ------------------------------------------------------------------ reporters

    /// @notice Manager adds or removes a reporter for one open quote. Takes effect in the same block.
    function setReporter(uint256 id, address reporter, bool allowed) external {
        Quote storage q = _open(id);
        if (msg.sender != q.manager) revert NotManager();
        if (reporter == address(0)) revert BadProvider();
        isReporter[id][reporter] = allowed;
        emit ReporterSet(id, reporter, allowed);
    }

    // ------------------------------------------------------------------ costs

    /// @notice Pay a cost line through the contract: the payment goes straight to the provider in this call.
    ///         ETH quotes: send exactly `amount` as value. ERC-20 quotes: approve this contract first; the provider must
    ///         receive exactly `amount` (fee-on-transfer tokens are refused).
    function payCost(uint256 id, uint8 component, address provider, uint256 amount, bytes32 evidence)
        external
        payable
        nonReentrant
    {
        Quote storage q = _open(id);
        if (msg.sender != q.manager && !isReporter[id][msg.sender]) revert NotManagerOrReporter();
        _checkLine(component, provider, amount);
        if (provider == msg.sender) revert BadProvider();
        uint32 line = _addCost(q, component, amount);
        emit CostRecorded(id, line, component, PAID, provider, amount, evidence, msg.sender, msg.sender);
        _pay(q.asset, msg.sender, provider, amount);
    }

    /// @notice Record a cost paid elsewhere (an invoice, a cloud bill), signed off-chain with EIP-712 by the manager or a
    ///         reporter. Anyone may submit it. `providerSig` may be empty; when given it must be the provider's signature
    ///         over the same line, and the line is then marked as confirmed by the provider.
    function recordCost(CostLine calldata c, bytes calldata signerSig, bytes calldata providerSig) external {
        Quote storage q = _open(c.quoteId);
        _checkLine(c.component, c.provider, c.amount);
        bytes32 digest = lineDigest(c);
        if (usedLine[digest]) revert LineUsed();
        address signer = _recover(digest, signerSig);
        if (signer != q.manager && !isReporter[c.quoteId][signer]) revert NotManagerOrReporter();
        uint8 kind = SIGNED;
        if (providerSig.length != 0) {
            if (_recover(digest, providerSig) != c.provider) revert BadSignature();
            kind = CONFIRMED;
        }
        usedLine[digest] = true;
        _emitSigned(c, _addCost(q, c.component, c.amount), kind, signer);
    }

    function _emitSigned(CostLine calldata c, uint32 line, uint8 kind, address signer) private {
        emit CostRecorded(c.quoteId, line, c.component, kind, c.provider, c.amount, c.evidence, signer, msg.sender);
    }

    // ------------------------------------------------------------------ reward

    /// @notice Pay the task reward through the contract; it goes straight to the quote's manager in this call.
    function payReward(uint256 id, uint256 amount, bytes32 evidence) external payable nonReentrant {
        Quote storage q = _open(id);
        if (q.poster != address(0) && msg.sender != q.poster) revert NotPoster();
        if (msg.sender == q.manager) revert NotPoster();
        if (amount == 0) revert ZeroAmount();
        uint32 line = _addReward(q, amount);
        emit RewardRecorded(id, line, PAID, msg.sender, amount, evidence);
        _pay(q.asset, msg.sender, q.manager, amount);
    }

    /// @notice Manager declares a reward received outside this contract (marked DECLARED, with an evidence hash).
    function declareReward(uint256 id, uint256 amount, bytes32 evidence) external {
        Quote storage q = _open(id);
        if (msg.sender != q.manager) revert NotManager();
        if (amount == 0) revert ZeroAmount();
        uint32 line = _addReward(q, amount);
        emit RewardRecorded(id, line, DECLARED, msg.sender, amount, evidence);
    }

    // ------------------------------------------------------------------ settle

    /// @notice Close the quote: actual net vs estimated net of the chosen task and the component that cut the margin most.
    ///         The manager may settle any time; anyone may settle after the settle deadline. Moves no money.
    function settle(uint256 id) external {
        Quote storage q = _open(id);
        if (msg.sender != q.manager && block.timestamp < q.settleBy) revert TooEarly();
        (int256 est, int256 act, uint8 cut, uint256 cutAmount, uint8 largest) = _result(q);
        q.status = SETTLED;
        q.settledAt = uint40(block.timestamp);
        q.actualNet = act;
        q.cut = cut;
        q.largest = largest;
        emit QuoteSettled(id, est, act, cut, cutAmount, largest, msg.sender);
    }

    // ------------------------------------------------------------------ views

    function getQuote(uint256 id) external view returns (Quote memory) {
        if (_quotes[id].status == 0) revert NoQuote();
        return _quotes[id];
    }

    /// @notice The result settle() would record right now (or recorded, once settled).
    function report(uint256 id)
        external
        view
        returns (int256 estimatedNet, int256 actualNet, uint8 cut, uint256 cutAmount, uint8 largest)
    {
        Quote storage q = _quotes[id];
        if (q.status == 0) revert NoQuote();
        return _result(q);
    }

    /// @notice Pure comparison of two tasks, the same arithmetic the site runs in the browser.
    function compare(Task calldata a, Task calldata b)
        external
        pure
        returns (int256 netA, int256 netB, uint256 gap, uint8 better)
    {
        return CasiqMarginMath.compare(a.reward, a.dataCost, a.computeCost, b.reward, b.dataCost, b.computeCost);
    }

    /// @notice EIP-712 digest of a cost line; the manager/reporter and (optionally) the provider sign this.
    function lineDigest(CostLine calldata c) public view returns (bytes32) {
        bytes32 structHash =
            keccak256(abi.encode(COST_LINE_TYPEHASH, c.quoteId, c.component, c.provider, c.amount, c.evidence, c.salt));
        return keccak256(abi.encodePacked("\x19\x01", domainSeparator(), structHash));
    }

    function domainSeparator() public view returns (bytes32) {
        return block.chainid == _chainId ? _domain : _buildDomain();
    }

    // ------------------------------------------------------------------ internals

    function _open(uint256 id) private view returns (Quote storage q) {
        q = _quotes[id];
        if (q.status == 0) revert NoQuote();
        if (q.status != OPEN) revert NotOpen();
    }

    function _checkLine(uint8 component, address provider, uint256 amount) private view {
        if (component < CasiqMarginMath.DATA || component > CasiqMarginMath.OTHER) revert BadComponent();
        if (provider == address(0) || provider == address(this)) revert BadProvider();
        if (amount == 0) revert ZeroAmount();
        if (amount > type(uint128).max) revert AmountTooLarge();
    }

    function _addCost(Quote storage q, uint8 component, uint256 amount) private returns (uint32 line) {
        if (component == CasiqMarginMath.DATA) q.actualData = _add(q.actualData, amount);
        else if (component == CasiqMarginMath.COMPUTE) q.actualCompute = _add(q.actualCompute, amount);
        else q.actualOther = _add(q.actualOther, amount);
        line = ++q.lines;
    }

    function _addReward(Quote storage q, uint256 amount) private returns (uint32 line) {
        q.rewardGot = _add(q.rewardGot, amount);
        line = ++q.lines;
    }

    function _add(uint128 x, uint256 y) private pure returns (uint128) {
        uint256 s = uint256(x) + y;
        if (s > type(uint128).max) revert AmountTooLarge();
        return uint128(s);
    }

    function _result(Quote storage q)
        private
        view
        returns (int256 est, int256 act, uint8 cut, uint256 cutAmount, uint8 largest)
    {
        Task storage t = q.chosen == 0 ? q.a : q.b;
        est = CasiqMarginMath.net(t.reward, t.dataCost, t.computeCost);
        act = int256(uint256(q.rewardGot)) - int256(uint256(q.actualData)) - int256(uint256(q.actualCompute))
            - int256(uint256(q.actualOther));
        (cut, cutAmount) = CasiqMarginMath.biggestOverrun(
            t.reward, t.dataCost, t.computeCost, q.rewardGot, q.actualData, q.actualCompute, q.actualOther
        );
        largest = CasiqMarginMath.largestCost(q.actualData, q.actualCompute, q.actualOther);
    }

    /// Forwards a payment from `from` to `to` in this call; the contract keeps nothing.
    function _pay(address asset, address from, address to, uint256 amount) private {
        if (asset == address(0)) {
            if (msg.value != amount) revert WrongValue();
            (bool ok,) = to.call{value: amount}("");
            if (!ok) revert TransferFailed();
            return;
        }
        if (msg.value != 0) revert WrongValue();
        uint256 before = _balanceOf(asset, to);
        (bool success, bytes memory ret) = asset.call(abi.encodeWithSelector(0x23b872dd, from, to, amount));
        if (!success || (ret.length != 0 && (ret.length < 32 || !abi.decode(ret, (bool))))) revert TransferFailed();
        if (_balanceOf(asset, to) - before != amount) revert ReceivedMismatch();
    }

    function _balanceOf(address asset, address who) private view returns (uint256) {
        (bool ok, bytes memory ret) = asset.staticcall(abi.encodeWithSelector(0x70a08231, who));
        if (!ok || ret.length < 32) revert TransferFailed();
        return abi.decode(ret, (uint256));
    }

    function _recover(bytes32 digest, bytes calldata sig) private pure returns (address signer) {
        if (sig.length != 65) revert BadSignature();
        bytes32 r = bytes32(sig[0:32]);
        bytes32 s = bytes32(sig[32:64]);
        uint8 v = uint8(sig[64]);
        if (uint256(s) > HALF_N || (v != 27 && v != 28)) revert BadSignature();
        signer = ecrecover(digest, v, r, s);
        if (signer == address(0)) revert BadSignature();
    }

    function _buildDomain() private view returns (bytes32) {
        return keccak256(abi.encode(DOMAIN_TYPEHASH, NAME_HASH, VERSION_HASH, block.chainid, address(this)));
    }
}

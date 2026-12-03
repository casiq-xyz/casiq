// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {CasiqQuoteLedger} from "../src/CasiqQuoteLedger.sol";
import {TestToken, FeeToken, FalseToken, NoReturnToken, ReentrantProvider, RejectingProvider} from "./Helpers.sol";

contract CasiqQuoteLedgerTest is Test {
    CasiqQuoteLedger ledger;
    TestToken usd;

    uint256 managerKey = 0xA11CE;
    uint256 reporterKey = 0xB0B;
    uint256 providerKey = 0xCAFE;
    uint256 strangerKey = 0xD00D;
    address manager;
    address reporter;
    address provider;
    address stranger;
    address poster = address(0x9057);

    function setUp() public {
        ledger = new CasiqQuoteLedger();
        usd = new TestToken();
        manager = vm.addr(managerKey);
        reporter = vm.addr(reporterKey);
        provider = vm.addr(providerKey);
        stranger = vm.addr(strangerKey);
        vm.deal(manager, 100 ether);
        vm.deal(reporter, 100 ether);
        vm.deal(poster, 100 ether);
        vm.deal(stranger, 100 ether);
    }

    // ---------------------------------------------------------------- helpers

    // The order's example: A pays 100 and costs 80, B pays 70 and costs 20.
    function _a() internal pure returns (CasiqQuoteLedger.Task memory) {
        return CasiqQuoteLedger.Task(100 ether, 50 ether, 30 ether, keccak256("task A"));
    }

    function _b() internal pure returns (CasiqQuoteLedger.Task memory) {
        return CasiqQuoteLedger.Task(70 ether, 12 ether, 8 ether, keccak256("task B"));
    }

    function _commit(address asset, address who, address posterAddr) internal returns (uint256 id) {
        vm.prank(who);
        id = ledger.commitPair(asset, posterAddr, _a(), _b(), 1, 7 days);
    }

    function _line(uint256 id, uint8 comp, uint256 amount, bytes32 salt) internal view returns (CasiqQuoteLedger.CostLine memory) {
        return CasiqQuoteLedger.CostLine(id, comp, provider, amount, keccak256("invoice"), salt);
    }

    function _sign(uint256 key, bytes32 digest) internal pure returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, digest);
        return abi.encodePacked(r, s, v);
    }

    // ---------------------------------------------------------------- commit

    function test_commit_records_pair_and_nets() public {
        uint256 id = _commit(address(0), manager, address(0));
        CasiqQuoteLedger.Quote memory q = ledger.getQuote(id);
        assertEq(q.manager, manager);
        assertEq(q.chosen, 1);
        assertEq(q.status, 1);
        assertEq(q.a.reward, 100 ether);
        assertEq(q.b.computeCost, 8 ether);
        assertEq(q.settleBy, block.timestamp + 7 days);
        (int256 est,,,,) = ledger.report(id);
        assertEq(est, 50 ether);
        (int256 netA, int256 netB, uint256 gap, uint8 better) = ledger.compare(_a(), _b());
        assertEq(netA, 20 ether);
        assertEq(netB, 50 ether);
        assertEq(gap, 30 ether);
        assertEq(better, 1);
    }

    function test_commit_emits_hash() public {
        vm.recordLogs();
        _commit(address(0), manager, address(0));
        assertEq(vm.getRecordedLogs().length, 1);
    }

    function test_commit_refuses_bad_choice_window_asset() public {
        vm.startPrank(manager);
        vm.expectRevert(CasiqQuoteLedger.BadChoice.selector);
        ledger.commitPair(address(0), address(0), _a(), _b(), 2, 7 days);
        vm.expectRevert(CasiqQuoteLedger.BadWindow.selector);
        ledger.commitPair(address(0), address(0), _a(), _b(), 0, 59 minutes);
        vm.expectRevert(CasiqQuoteLedger.BadWindow.selector);
        ledger.commitPair(address(0), address(0), _a(), _b(), 0, 181 days);
        vm.expectRevert(CasiqQuoteLedger.BadAsset.selector);
        ledger.commitPair(address(0x1234), address(0), _a(), _b(), 0, 7 days);
        vm.stopPrank();
    }

    function test_unknown_quote_reverts() public {
        vm.expectRevert(CasiqQuoteLedger.NoQuote.selector);
        ledger.getQuote(7);
        vm.expectRevert(CasiqQuoteLedger.NoQuote.selector);
        ledger.settle(7);
    }

    // ---------------------------------------------------------------- pay cost (ETH)

    function test_payCost_eth_forwards_to_provider() public {
        uint256 id = _commit(address(0), manager, address(0));
        uint256 before = provider.balance;
        vm.prank(manager);
        ledger.payCost{value: 3 ether}(id, 1, provider, 3 ether, keccak256("data receipt"));
        assertEq(provider.balance - before, 3 ether);
        assertEq(address(ledger).balance, 0);
        CasiqQuoteLedger.Quote memory q = ledger.getQuote(id);
        assertEq(q.actualData, 3 ether);
        assertEq(q.lines, 1);
    }

    function test_payCost_wrong_value_reverts() public {
        uint256 id = _commit(address(0), manager, address(0));
        vm.prank(manager);
        vm.expectRevert(CasiqQuoteLedger.WrongValue.selector);
        ledger.payCost{value: 1 ether}(id, 1, provider, 2 ether, bytes32(0));
    }

    function test_payCost_refuses_stranger_and_self() public {
        uint256 id = _commit(address(0), manager, address(0));
        vm.prank(stranger);
        vm.expectRevert(CasiqQuoteLedger.NotManagerOrReporter.selector);
        ledger.payCost{value: 1 ether}(id, 1, provider, 1 ether, bytes32(0));
        vm.prank(manager);
        vm.expectRevert(CasiqQuoteLedger.BadProvider.selector);
        ledger.payCost{value: 1 ether}(id, 1, manager, 1 ether, bytes32(0));
        vm.prank(manager);
        vm.expectRevert(CasiqQuoteLedger.BadProvider.selector);
        ledger.payCost{value: 1 ether}(id, 1, address(ledger), 1 ether, bytes32(0));
        vm.prank(manager);
        vm.expectRevert(CasiqQuoteLedger.BadComponent.selector);
        ledger.payCost{value: 1 ether}(id, 4, provider, 1 ether, bytes32(0));
        vm.prank(manager);
        vm.expectRevert(CasiqQuoteLedger.BadComponent.selector);
        ledger.payCost{value: 1 ether}(id, 0, provider, 1 ether, bytes32(0));
        vm.prank(manager);
        vm.expectRevert(CasiqQuoteLedger.ZeroAmount.selector);
        ledger.payCost{value: 0}(id, 1, provider, 0, bytes32(0));
    }

    function test_reporter_can_pay_until_removed_same_block() public {
        uint256 id = _commit(address(0), manager, address(0));
        vm.prank(manager);
        ledger.setReporter(id, reporter, true);
        vm.prank(reporter);
        ledger.payCost{value: 1 ether}(id, 2, provider, 1 ether, bytes32(0));
        vm.prank(manager);
        ledger.setReporter(id, reporter, false);
        vm.prank(reporter);
        vm.expectRevert(CasiqQuoteLedger.NotManagerOrReporter.selector);
        ledger.payCost{value: 1 ether}(id, 2, provider, 1 ether, bytes32(0));
    }

    function test_only_manager_sets_reporters() public {
        uint256 id = _commit(address(0), manager, address(0));
        vm.prank(reporter);
        vm.expectRevert(CasiqQuoteLedger.NotManager.selector);
        ledger.setReporter(id, reporter, true);
        vm.prank(manager);
        vm.expectRevert(CasiqQuoteLedger.BadProvider.selector);
        ledger.setReporter(id, address(0), true);
    }

    function test_rejecting_provider_reverts_whole_payment() public {
        uint256 id = _commit(address(0), manager, address(0));
        RejectingProvider p = new RejectingProvider();
        vm.prank(manager);
        vm.expectRevert(CasiqQuoteLedger.TransferFailed.selector);
        ledger.payCost{value: 1 ether}(id, 1, address(p), 1 ether, bytes32(0));
        assertEq(ledger.getQuote(id).actualData, 0);
    }

    function test_reentrant_provider_cannot_reenter() public {
        uint256 id = _commit(address(0), manager, address(0));
        ReentrantProvider p = new ReentrantProvider(ledger);
        p.setQuote(id);
        vm.prank(manager);
        ledger.payCost{value: 1 ether}(id, 1, address(p), 1 ether, bytes32(0));
        assertTrue(p.tried());
        assertFalse(p.reentered());
        assertEq(ledger.getQuote(id).rewardGot, 0);
        assertEq(address(ledger).balance, 0);
        assertEq(address(p).balance, 1 ether);
    }

    function test_no_plain_eth_accepted() public {
        vm.prank(stranger);
        (bool ok,) = address(ledger).call{value: 1 ether}("");
        assertFalse(ok);
    }

    // ---------------------------------------------------------------- pay cost (ERC-20)

    function test_payCost_token_forwards_exact() public {
        uint256 id = _commit(address(usd), manager, address(0));
        usd.mint(manager, 1_000e6);
        vm.prank(manager);
        usd.approve(address(ledger), 400e6);
        vm.prank(manager);
        ledger.payCost(id, 2, provider, 400e6, bytes32(0));
        assertEq(usd.balanceOf(provider), 400e6);
        assertEq(usd.balanceOf(address(ledger)), 0);
        assertEq(ledger.getQuote(id).actualCompute, 400e6);
    }

    function test_payCost_token_refuses_value() public {
        uint256 id = _commit(address(usd), manager, address(0));
        usd.mint(manager, 10e6);
        vm.prank(manager);
        usd.approve(address(ledger), 10e6);
        vm.prank(manager);
        vm.expectRevert(CasiqQuoteLedger.WrongValue.selector);
        ledger.payCost{value: 1}(id, 2, provider, 10e6, bytes32(0));
    }

    function test_fee_on_transfer_refused() public {
        FeeToken fee = new FeeToken();
        uint256 id = _commit(address(fee), manager, address(0));
        fee.mint(manager, 1_000e6);
        vm.prank(manager);
        fee.approve(address(ledger), 1_000e6);
        vm.prank(manager);
        vm.expectRevert(CasiqQuoteLedger.ReceivedMismatch.selector);
        ledger.payCost(id, 1, provider, 1_000e6, bytes32(0));
    }

    function test_false_returning_token_refused() public {
        FalseToken f = new FalseToken();
        uint256 id = _commit(address(f), manager, address(0));
        vm.prank(manager);
        vm.expectRevert(CasiqQuoteLedger.TransferFailed.selector);
        ledger.payCost(id, 1, provider, 5, bytes32(0));
    }

    function test_no_return_token_works() public {
        NoReturnToken t = new NoReturnToken();
        uint256 id = _commit(address(t), manager, address(0));
        t.mint(manager, 50);
        vm.prank(manager);
        t.approve(address(ledger), 50);
        vm.prank(manager);
        ledger.payCost(id, 3, provider, 50, bytes32(0));
        assertEq(t.balanceOf(provider), 50);
        assertEq(ledger.getQuote(id).actualOther, 50);
    }

    function test_token_without_allowance_reverts() public {
        uint256 id = _commit(address(usd), manager, address(0));
        usd.mint(manager, 10e6);
        vm.prank(manager);
        vm.expectRevert(CasiqQuoteLedger.TransferFailed.selector);
        ledger.payCost(id, 1, provider, 10e6, bytes32(0));
    }

    // ---------------------------------------------------------------- signed cost lines

    function test_recordCost_signed_by_manager_submitted_by_anyone() public {
        uint256 id = _commit(address(0), manager, address(0));
        CasiqQuoteLedger.CostLine memory c = _line(id, 2, 9 ether, bytes32(uint256(1)));
        bytes memory sig = _sign(managerKey, ledger.lineDigest(c));
        vm.prank(stranger);
        ledger.recordCost(c, sig, "");
        assertEq(ledger.getQuote(id).actualCompute, 9 ether);
        assertTrue(ledger.usedLine(ledger.lineDigest(c)));
    }

    function test_recordCost_with_provider_cosign() public {
        uint256 id = _commit(address(0), manager, address(0));
        vm.prank(manager);
        ledger.setReporter(id, reporter, true);
        CasiqQuoteLedger.CostLine memory c = _line(id, 1, 2 ether, bytes32(uint256(2)));
        bytes32 d = ledger.lineDigest(c);
        vm.recordLogs();
        ledger.recordCost(c, _sign(reporterKey, d), _sign(providerKey, d));
        assertEq(ledger.getQuote(id).actualData, 2 ether);
    }

    function test_recordCost_replay_refused() public {
        uint256 id = _commit(address(0), manager, address(0));
        CasiqQuoteLedger.CostLine memory c = _line(id, 2, 1 ether, bytes32(uint256(3)));
        bytes memory sig = _sign(managerKey, ledger.lineDigest(c));
        ledger.recordCost(c, sig, "");
        vm.expectRevert(CasiqQuoteLedger.LineUsed.selector);
        ledger.recordCost(c, sig, "");
    }

    function test_recordCost_wrong_signers_refused() public {
        uint256 id = _commit(address(0), manager, address(0));
        CasiqQuoteLedger.CostLine memory c = _line(id, 2, 1 ether, bytes32(uint256(4)));
        bytes32 d = ledger.lineDigest(c);
        vm.expectRevert(CasiqQuoteLedger.NotManagerOrReporter.selector);
        ledger.recordCost(c, _sign(strangerKey, d), "");
        vm.expectRevert(CasiqQuoteLedger.BadSignature.selector);
        ledger.recordCost(c, _sign(managerKey, d), _sign(strangerKey, d));
        vm.expectRevert(CasiqQuoteLedger.BadSignature.selector);
        ledger.recordCost(c, hex"1234", "");
    }

    function test_recordCost_malleable_signature_refused() public {
        uint256 id = _commit(address(0), manager, address(0));
        CasiqQuoteLedger.CostLine memory c = _line(id, 2, 1 ether, bytes32(uint256(5)));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(managerKey, ledger.lineDigest(c));
        uint256 n = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141;
        bytes memory flipped = abi.encodePacked(r, bytes32(n - uint256(s)), v == 27 ? uint8(28) : uint8(27));
        vm.expectRevert(CasiqQuoteLedger.BadSignature.selector);
        ledger.recordCost(c, flipped, "");
    }

    function test_signature_bound_to_quote_and_amount() public {
        uint256 id = _commit(address(0), manager, address(0));
        uint256 id2 = _commit(address(0), stranger, address(0));
        CasiqQuoteLedger.CostLine memory c = _line(id, 2, 1 ether, bytes32(uint256(6)));
        bytes memory sig = _sign(managerKey, ledger.lineDigest(c));
        c.amount = 5 ether;
        vm.expectRevert(CasiqQuoteLedger.NotManagerOrReporter.selector);
        ledger.recordCost(c, sig, "");
        c.amount = 1 ether;
        c.quoteId = id2;
        vm.expectRevert(CasiqQuoteLedger.NotManagerOrReporter.selector);
        ledger.recordCost(c, sig, "");
    }

    function test_reporter_of_other_quote_refused() public {
        uint256 id = _commit(address(0), manager, address(0));
        uint256 id2 = _commit(address(0), manager, address(0));
        vm.prank(manager);
        ledger.setReporter(id2, reporter, true);
        CasiqQuoteLedger.CostLine memory c = _line(id, 2, 1 ether, bytes32(uint256(7)));
        bytes memory sig = _sign(reporterKey, ledger.lineDigest(c));
        vm.expectRevert(CasiqQuoteLedger.NotManagerOrReporter.selector);
        ledger.recordCost(c, sig, "");
    }

    // ---------------------------------------------------------------- reward

    function test_payReward_goes_to_manager() public {
        uint256 id = _commit(address(0), manager, poster);
        uint256 before = manager.balance;
        vm.prank(poster);
        ledger.payReward{value: 60 ether}(id, 60 ether, keccak256("job 42"));
        assertEq(manager.balance - before, 60 ether);
        assertEq(ledger.getQuote(id).rewardGot, 60 ether);
        assertEq(address(ledger).balance, 0);
    }

    function test_payReward_poster_only_when_named() public {
        uint256 id = _commit(address(0), manager, poster);
        vm.prank(stranger);
        vm.expectRevert(CasiqQuoteLedger.NotPoster.selector);
        ledger.payReward{value: 1 ether}(id, 1 ether, bytes32(0));
    }

    function test_payReward_open_but_not_by_manager() public {
        uint256 id = _commit(address(0), manager, address(0));
        vm.prank(stranger);
        ledger.payReward{value: 1 ether}(id, 1 ether, bytes32(0));
        vm.prank(manager);
        vm.expectRevert(CasiqQuoteLedger.NotPoster.selector);
        ledger.payReward{value: 1 ether}(id, 1 ether, bytes32(0));
    }

    function test_declareReward_manager_only() public {
        uint256 id = _commit(address(0), manager, address(0));
        vm.prank(stranger);
        vm.expectRevert(CasiqQuoteLedger.NotManager.selector);
        ledger.declareReward(id, 1 ether, bytes32(0));
        vm.prank(manager);
        ledger.declareReward(id, 70 ether, keccak256("payout email"));
        assertEq(ledger.getQuote(id).rewardGot, 70 ether);
    }

    // ---------------------------------------------------------------- settle

    function test_settle_full_flow_and_cut() public {
        uint256 id = _commit(address(0), manager, poster);
        // Chosen task B: quoted 70 reward, 12 data, 8 compute (net 50).
        vm.startPrank(manager);
        ledger.payCost{value: 12 ether}(id, 1, provider, 12 ether, bytes32(0));
        ledger.payCost{value: 15 ether}(id, 2, provider, 15 ether, bytes32(0)); // compute ran 7 over
        ledger.payCost{value: 1 ether}(id, 3, provider, 1 ether, bytes32(0));
        vm.stopPrank();
        vm.prank(poster);
        ledger.payReward{value: 70 ether}(id, 70 ether, bytes32(0));
        (int256 est, int256 act, uint8 cut, uint256 cutAmount, uint8 largest) = ledger.report(id);
        assertEq(est, 50 ether);
        assertEq(act, 42 ether);
        assertEq(cut, 2);
        assertEq(cutAmount, 7 ether);
        assertEq(largest, 2);
        vm.prank(manager);
        ledger.settle(id);
        CasiqQuoteLedger.Quote memory q = ledger.getQuote(id);
        assertEq(q.status, 2);
        assertEq(q.actualNet, 42 ether);
        assertEq(q.cut, 2);
        assertEq(q.largest, 2);
    }

    function test_settle_reward_shortfall_wins() public {
        uint256 id = _commit(address(0), manager, address(0));
        vm.prank(manager);
        ledger.declareReward(id, 40 ether, bytes32(0)); // 30 short
        vm.prank(manager);
        ledger.payCost{value: 13 ether}(id, 1, provider, 13 ether, bytes32(0)); // 1 over
        (, int256 act, uint8 cut, uint256 amt,) = ledger.report(id);
        assertEq(act, 27 ether);
        assertEq(cut, 4);
        assertEq(amt, 30 ether);
    }

    function test_settle_nothing_worse() public {
        uint256 id = _commit(address(0), manager, address(0));
        vm.prank(manager);
        ledger.declareReward(id, 70 ether, bytes32(0));
        (, int256 act, uint8 cut,, uint8 largest) = ledger.report(id);
        assertEq(act, 70 ether);
        assertEq(cut, 0);
        assertEq(largest, 0);
    }

    function test_settle_rules() public {
        uint256 id = _commit(address(0), manager, address(0));
        vm.prank(stranger);
        vm.expectRevert(CasiqQuoteLedger.TooEarly.selector);
        ledger.settle(id);
        vm.warp(block.timestamp + 7 days);
        vm.prank(stranger);
        ledger.settle(id);
        vm.expectRevert(CasiqQuoteLedger.NotOpen.selector);
        ledger.settle(id);
        vm.prank(manager);
        vm.expectRevert(CasiqQuoteLedger.NotOpen.selector);
        ledger.payCost{value: 1 ether}(id, 1, provider, 1 ether, bytes32(0));
        vm.prank(manager);
        vm.expectRevert(CasiqQuoteLedger.NotOpen.selector);
        ledger.declareReward(id, 1 ether, bytes32(0));
        vm.prank(manager);
        vm.expectRevert(CasiqQuoteLedger.NotOpen.selector);
        ledger.setReporter(id, reporter, true);
        CasiqQuoteLedger.CostLine memory c = _line(id, 2, 1 ether, bytes32(uint256(9)));
        bytes memory sig = _sign(managerKey, ledger.lineDigest(c));
        vm.expectRevert(CasiqQuoteLedger.NotOpen.selector);
        ledger.recordCost(c, sig, "");
    }

    function test_amount_overflow_refused() public {
        uint256 id = _commit(address(0), manager, address(0));
        CasiqQuoteLedger.CostLine memory c = _line(id, 2, uint256(type(uint128).max) + 1, bytes32(uint256(10)));
        bytes memory sig = _sign(managerKey, ledger.lineDigest(c));
        vm.expectRevert(CasiqQuoteLedger.AmountTooLarge.selector);
        ledger.recordCost(c, sig, "");
        CasiqQuoteLedger.CostLine memory c1 = _line(id, 2, type(uint128).max, bytes32(uint256(11)));
        ledger.recordCost(c1, _sign(managerKey, ledger.lineDigest(c1)), "");
        CasiqQuoteLedger.CostLine memory c2 = _line(id, 2, 1, bytes32(uint256(12)));
        bytes memory sig2 = _sign(managerKey, ledger.lineDigest(c2));
        vm.expectRevert(CasiqQuoteLedger.AmountTooLarge.selector);
        ledger.recordCost(c2, sig2, "");
    }

    function test_domain_changes_with_chain() public {
        bytes32 d1 = ledger.domainSeparator();
        vm.chainId(4663);
        assertTrue(ledger.domainSeparator() != d1);
    }

    // ---------------------------------------------------------------- fuzz

    function testFuzz_compare_matches_reference(uint128 rA, uint128 dA, uint128 cA, uint128 rB, uint128 dB, uint128 cB) public view {
        (int256 netA, int256 netB, uint256 gap, uint8 better) = ledger.compare(
            CasiqQuoteLedger.Task(rA, dA, cA, bytes32(0)), CasiqQuoteLedger.Task(rB, dB, cB, bytes32(0))
        );
        assertEq(netA, int256(uint256(rA)) - int256(uint256(dA)) - int256(uint256(cA)));
        assertEq(netB, int256(uint256(rB)) - int256(uint256(dB)) - int256(uint256(cB)));
        if (netA > netB) {
            assertEq(better, 0);
            assertEq(gap, uint256(netA - netB));
        } else if (netB > netA) {
            assertEq(better, 1);
            assertEq(gap, uint256(netB - netA));
        } else {
            assertEq(better, 2);
            assertEq(gap, 0);
        }
    }

    function testFuzz_actual_net_is_reward_minus_costs(uint96 reward, uint96 data, uint96 compute, uint96 other) public {
        uint256 id = _commit(address(0), manager, address(0));
        vm.startPrank(manager);
        if (reward > 0) ledger.declareReward(id, reward, bytes32(0));
        vm.deal(manager, uint256(data) + compute + other + 1 ether);
        if (data > 0) ledger.payCost{value: data}(id, 1, provider, data, bytes32(0));
        if (compute > 0) ledger.payCost{value: compute}(id, 2, provider, compute, bytes32(0));
        if (other > 0) ledger.payCost{value: other}(id, 3, provider, other, bytes32(0));
        ledger.settle(id);
        vm.stopPrank();
        CasiqQuoteLedger.Quote memory q = ledger.getQuote(id);
        assertEq(q.actualNet, int256(uint256(reward)) - int256(uint256(data)) - int256(uint256(compute)) - int256(uint256(other)));
        assertEq(address(ledger).balance, 0);
    }
}

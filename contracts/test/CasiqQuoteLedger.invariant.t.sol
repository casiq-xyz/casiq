// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {CasiqQuoteLedger} from "../src/CasiqQuoteLedger.sol";
import {TestToken} from "./Helpers.sol";

/// Random sequences of commits, payments, signed lines, rewards and settlements by several actors.
contract LedgerHandler is Test {
    CasiqQuoteLedger public ledger;
    TestToken public usd;
    uint256[4] keys = [uint256(0xA1), 0xA2, 0xA3, 0xA4];
    address[4] public actors;
    address public provider = address(0x9999);
    uint256[] public ids;
    // Ghost sums per quote, kept by the handler from what it really sent.
    mapping(uint256 => uint256) public ghostCosts;
    mapping(uint256 => uint256) public ghostReward;
    mapping(uint256 => int256) public settledNet;
    mapping(uint256 => bool) public wasSettled;
    uint256 public ghostProviderEth;
    uint256 public ghostProviderUsd;
    uint256 salt;

    constructor(CasiqQuoteLedger l, TestToken t) {
        ledger = l;
        usd = t;
        for (uint256 i; i < 4; i++) {
            actors[i] = vm.addr(keys[i]);
            vm.deal(actors[i], 1e30);
            usd.mint(actors[i], 1e30);
            vm.prank(actors[i]);
            usd.approve(address(l), type(uint256).max);
        }
    }

    function idCount() external view returns (uint256) {
        return ids.length;
    }

    function commit(uint256 who, bool token, uint64 r, uint64 d, uint64 c) external {
        who = bound(who, 0, 3);
        vm.prank(actors[who]);
        uint256 id = ledger.commitPair(
            token ? address(usd) : address(0),
            address(0),
            CasiqQuoteLedger.Task(r, d, c, bytes32(0)),
            CasiqQuoteLedger.Task(c, r, d, bytes32(0)),
            uint8(r % 2),
            1 days
        );
        ids.push(id);
    }

    function pay(uint256 pick, uint256 who, uint8 comp, uint64 amount) external {
        if (ids.length == 0) return;
        uint256 id = ids[bound(pick, 0, ids.length - 1)];
        who = bound(who, 0, 3);
        comp = uint8(bound(comp, 1, 3));
        amount = uint64(bound(amount, 1, type(uint64).max));
        CasiqQuoteLedger.Quote memory q = ledger.getQuote(id);
        bool eth = q.asset == address(0);
        vm.prank(actors[who]);
        try ledger.payCost{value: eth ? amount : 0}(id, comp, provider, amount, bytes32(0)) {
            ghostCosts[id] += amount;
            if (eth) ghostProviderEth += amount;
            else ghostProviderUsd += amount;
        } catch {}
    }

    function signed(uint256 pick, uint256 who, uint8 comp, uint64 amount) external {
        if (ids.length == 0) return;
        uint256 id = ids[bound(pick, 0, ids.length - 1)];
        who = bound(who, 0, 3);
        comp = uint8(bound(comp, 1, 3));
        amount = uint64(bound(amount, 1, type(uint64).max));
        CasiqQuoteLedger.CostLine memory c = CasiqQuoteLedger.CostLine(id, comp, provider, amount, bytes32(0), bytes32(++salt));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(keys[who], ledger.lineDigest(c));
        try ledger.recordCost(c, abi.encodePacked(r, s, v), "") {
            ghostCosts[id] += amount;
        } catch {}
    }

    function reward(uint256 pick, uint256 who, uint64 amount, bool declare) external {
        if (ids.length == 0) return;
        uint256 id = ids[bound(pick, 0, ids.length - 1)];
        who = bound(who, 0, 3);
        amount = uint64(bound(amount, 1, type(uint64).max));
        CasiqQuoteLedger.Quote memory q = ledger.getQuote(id);
        bool eth = q.asset == address(0);
        vm.prank(actors[who]);
        if (declare) {
            try ledger.declareReward(id, amount, bytes32(0)) {
                ghostReward[id] += amount;
            } catch {}
        } else {
            try ledger.payReward{value: eth ? amount : 0}(id, amount, bytes32(0)) {
                ghostReward[id] += amount;
            } catch {}
        }
    }

    function settle(uint256 pick, uint256 who, uint32 wait) external {
        if (ids.length == 0) return;
        uint256 id = ids[bound(pick, 0, ids.length - 1)];
        who = bound(who, 0, 3);
        vm.warp(block.timestamp + bound(wait, 0, 2 days));
        vm.prank(actors[who]);
        try ledger.settle(id) {
            wasSettled[id] = true;
            settledNet[id] = ledger.getQuote(id).actualNet;
        } catch {}
    }
}

contract CasiqQuoteLedgerInvariant is Test {
    CasiqQuoteLedger ledger;
    TestToken usd;
    LedgerHandler h;

    function setUp() public {
        ledger = new CasiqQuoteLedger();
        usd = new TestToken();
        h = new LedgerHandler(ledger, usd);
        targetContract(address(h));
    }

    /// The ledger never keeps money between transactions.
    function invariant_holds_nothing() public view {
        assertEq(address(ledger).balance, 0);
        assertEq(usd.balanceOf(address(ledger)), 0);
    }

    /// Everything paid through the ledger reached the provider.
    function invariant_provider_got_every_payment() public view {
        assertEq(address(h.provider()).balance, h.ghostProviderEth());
        assertEq(usd.balanceOf(h.provider()), h.ghostProviderUsd());
    }

    /// Recorded sums equal what was really recorded, and a settled result never changes.
    function invariant_sums_and_settled_results() public view {
        uint256 n = h.idCount();
        for (uint256 i; i < n; i++) {
            uint256 id = h.ids(i);
            CasiqQuoteLedger.Quote memory q = ledger.getQuote(id);
            assertEq(uint256(q.actualData) + q.actualCompute + q.actualOther, h.ghostCosts(id));
            assertEq(q.rewardGot, h.ghostReward(id));
            if (h.wasSettled(id)) {
                assertEq(q.status, 2);
                assertEq(q.actualNet, h.settledNet(id));
            }
        }
    }

    function invariant_count_matches() public view {
        assertEq(ledger.quoteCount(), h.idCount());
    }
}

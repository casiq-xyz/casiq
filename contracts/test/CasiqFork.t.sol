// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {CasiqQuoteLedger} from "../src/CasiqQuoteLedger.sol";

interface IERC20 {
    function balanceOf(address) external view returns (uint256);
    function approve(address, uint256) external returns (bool);
    function decimals() external view returns (uint8);
    function symbol() external view returns (string memory);
}

interface IFeed {
    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80);
}

/// Runs against a fork of Robinhood Chain (chain 4663): FORK_URL=<rpc> forge test --match-contract CasiqFork --evm-version cancun
/// Without FORK_URL the tests skip.
contract CasiqForkTest is Test {
    address constant USDG = 0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168;
    address constant ETH_USD = 0x78F3556b67E17Df817D51Ef5a990cDaF09E8d3A9;
    CasiqQuoteLedger ledger;
    bool forked;
    uint256 managerKey = 0xA11CE;
    address manager;
    address provider = address(0xD47A);

    function setUp() public {
        string memory url = vm.envOr("FORK_URL", string(""));
        if (bytes(url).length == 0) return;
        vm.createSelectFork(url);
        forked = true;
        ledger = new CasiqQuoteLedger();
        manager = vm.addr(managerKey);
        vm.deal(manager, 10 ether);
    }

    function test_fork_chain_and_feed() public view {
        if (!forked) return;
        assertEq(block.chainid, 4663);
        (, int256 answer,, uint256 updatedAt,) = IFeed(ETH_USD).latestRoundData();
        assertGt(answer, 0);
        assertGt(updatedAt, 0);
        assertEq(IERC20(USDG).decimals(), 6);
    }

    function test_fork_eth_quote_end_to_end() public {
        if (!forked) return;
        vm.startPrank(manager);
        uint256 id = ledger.commitPair(
            address(0),
            address(0),
            CasiqQuoteLedger.Task(0.01 ether, 0.004 ether, 0.004 ether, keccak256("a")),
            CasiqQuoteLedger.Task(0.007 ether, 0.001 ether, 0.001 ether, keccak256("b")),
            1,
            1 days
        );
        ledger.payCost{value: 0.001 ether}(id, 1, provider, 0.001 ether, keccak256("data"));
        ledger.payCost{value: 0.0015 ether}(id, 2, provider, 0.0015 ether, keccak256("compute"));
        ledger.declareReward(id, 0.007 ether, keccak256("payout"));
        uint256 g = gasleft();
        ledger.settle(id);
        emit log_named_uint("settle gas", g - gasleft());
        vm.stopPrank();
        CasiqQuoteLedger.Quote memory q = ledger.getQuote(id);
        assertEq(q.actualNet, 0.0045 ether);
        assertEq(q.cut, 2);
        assertEq(provider.balance, 0.0025 ether);
        assertEq(address(ledger).balance, 0);
    }

    function test_fork_usdg_quote_pays_exact() public {
        if (!forked) return;
        deal(USDG, manager, 1_000e6);
        vm.startPrank(manager);
        uint256 id = ledger.commitPair(
            USDG,
            address(0),
            CasiqQuoteLedger.Task(100e6, 50e6, 30e6, bytes32(0)),
            CasiqQuoteLedger.Task(70e6, 12e6, 8e6, bytes32(0)),
            1,
            1 days
        );
        IERC20(USDG).approve(address(ledger), 20e6);
        ledger.payCost(id, 1, provider, 12e6, bytes32(0));
        ledger.payCost(id, 2, provider, 8e6, bytes32(0));
        vm.stopPrank();
        assertEq(IERC20(USDG).balanceOf(provider), 20e6);
        assertEq(IERC20(USDG).balanceOf(address(ledger)), 0);
        (int256 est, int256 act,,,) = ledger.report(id);
        assertEq(est, 50e6);
        assertEq(act, -20e6);
    }
}

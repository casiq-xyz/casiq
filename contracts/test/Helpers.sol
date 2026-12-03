// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {CasiqQuoteLedger} from "../src/CasiqQuoteLedger.sol";

/// Plain ERC-20 used by the tests.
contract TestToken {
    string public name = "Test Dollar";
    string public symbol = "TUSD";
    uint8 public decimals = 6;
    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    function mint(address to, uint256 v) external {
        balanceOf[to] += v;
        totalSupply += v;
    }

    function approve(address s, uint256 v) external returns (bool) {
        allowance[msg.sender][s] = v;
        return true;
    }

    function transfer(address to, uint256 v) external returns (bool) {
        balanceOf[msg.sender] -= v;
        balanceOf[to] += v;
        return true;
    }

    function transferFrom(address f, address to, uint256 v) public virtual returns (bool) {
        allowance[f][msg.sender] -= v;
        balanceOf[f] -= v;
        balanceOf[to] += v;
        return true;
    }
}

/// Takes 1% on every transfer: the ledger must refuse it.
contract FeeToken is TestToken {
    function transferFrom(address f, address to, uint256 v) public override returns (bool) {
        allowance[f][msg.sender] -= v;
        balanceOf[f] -= v;
        uint256 fee = v / 100;
        balanceOf[to] += v - fee;
        return true;
    }
}

/// Returns false instead of reverting.
contract FalseToken is TestToken {
    function transferFrom(address, address, uint256) public pure override returns (bool) {
        return false;
    }
}

/// USDT-style: no return value.
contract NoReturnToken {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    function mint(address to, uint256 v) external {
        balanceOf[to] += v;
    }

    function approve(address s, uint256 v) external {
        allowance[msg.sender][s] = v;
    }

    function transferFrom(address f, address to, uint256 v) external {
        allowance[f][msg.sender] -= v;
        balanceOf[f] -= v;
        balanceOf[to] += v;
    }
}

/// A provider that tries to re-enter the ledger when it receives ETH.
contract ReentrantProvider {
    CasiqQuoteLedger public ledger;
    uint256 public quoteId;
    bool public tried;
    bool public reentered;

    constructor(CasiqQuoteLedger l) {
        ledger = l;
    }

    function setQuote(uint256 id) external {
        quoteId = id;
    }

    receive() external payable {
        if (tried) return;
        tried = true;
        try ledger.payCost{value: 0}(quoteId, 1, address(0xBEEF), 0, bytes32(0)) {
            reentered = true;
        } catch {}
        try ledger.payReward{value: msg.value}(quoteId, msg.value, bytes32(0)) {
            reentered = true;
        } catch {}
    }
}

/// A provider that refuses ETH.
contract RejectingProvider {
    receive() external payable {
        revert("no");
    }
}

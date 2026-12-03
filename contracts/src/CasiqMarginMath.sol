// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title CasiqMarginMath
/// @notice Pure margin arithmetic for a quote pair: net of one task, the gap between two tasks, and which cost component
///         cut the realised margin the most. Amounts are in the smallest unit of the quote's asset (wei for ETH).
library CasiqMarginMath {
    /// Component codes used in cost lines.
    uint8 internal constant DATA = 1;
    uint8 internal constant COMPUTE = 2;
    uint8 internal constant OTHER = 3;

    /// Codes for "what cut the margin" (0 = nothing came in worse than the quote).
    uint8 internal constant CUT_NONE = 0;
    uint8 internal constant CUT_DATA = 1;
    uint8 internal constant CUT_COMPUTE = 2;
    uint8 internal constant CUT_OTHER = 3;
    uint8 internal constant CUT_REWARD = 4;

    /// @notice reward - data - compute, signed (a task can cost more than it pays).
    function net(uint256 reward, uint256 data, uint256 compute) internal pure returns (int256) {
        return int256(reward) - int256(data) - int256(compute);
    }

    /// @notice Net of both tasks, the absolute gap and which one keeps more (0 = A, 1 = B, 2 = equal).
    function compare(uint256 rA, uint256 dA, uint256 cA, uint256 rB, uint256 dB, uint256 cB)
        internal
        pure
        returns (int256 netA, int256 netB, uint256 gap, uint8 better)
    {
        netA = net(rA, dA, cA);
        netB = net(rB, dB, cB);
        if (netA > netB) {
            gap = uint256(netA - netB);
            better = 0;
        } else if (netB > netA) {
            gap = uint256(netB - netA);
            better = 1;
        } else {
            better = 2;
        }
    }

    /// @notice How much each part of the realised result came in worse than the quote, and the largest of them.
    /// @dev Ties go to the earlier code (data, compute, other, reward). A part that came in better than quoted counts as 0.
    function biggestOverrun(
        uint256 estReward,
        uint256 estData,
        uint256 estCompute,
        uint256 gotReward,
        uint256 actualData,
        uint256 actualCompute,
        uint256 actualOther
    ) internal pure returns (uint8 code, uint256 amount) {
        uint256 dataOver = actualData > estData ? actualData - estData : 0;
        uint256 computeOver = actualCompute > estCompute ? actualCompute - estCompute : 0;
        uint256 rewardShort = estReward > gotReward ? estReward - gotReward : 0;
        code = CUT_NONE;
        if (dataOver > amount) (code, amount) = (CUT_DATA, dataOver);
        if (computeOver > amount) (code, amount) = (CUT_COMPUTE, computeOver);
        if (actualOther > amount) (code, amount) = (CUT_OTHER, actualOther);
        if (rewardShort > amount) (code, amount) = (CUT_REWARD, rewardShort);
    }

    /// @notice The largest realised cost component (data, compute or other), 0 when nothing was spent.
    function largestCost(uint256 actualData, uint256 actualCompute, uint256 actualOther) internal pure returns (uint8 code) {
        uint256 top;
        if (actualData > top) (code, top) = (DATA, actualData);
        if (actualCompute > top) (code, top) = (COMPUTE, actualCompute);
        if (actualOther > top) (code, top) = (OTHER, actualOther);
    }
}

/*
 * The same arithmetic as contracts/src/CasiqMarginMath.sol, in the browser. The compare page runs it as you type; once the
 * ledger is deployed the page also asks the contract's compare() through eth_call and shows whether both agree.
 */

export type TaskInput = { reward: bigint; dataCost: bigint; computeCost: bigint };

export const COMPONENT = { 1: "Data", 2: "Compute", 3: "Other" } as const;
export type ComponentCode = keyof typeof COMPONENT;

/** What cut the margin most at settlement (contract codes CUT_*). */
export const CUT = { 0: "Nothing came in worse than the quote", 1: "Data cost above its quote", 2: "Compute cost above its estimate", 3: "Costs that were not in the quote", 4: "Reward below its quote" } as const;
export const CUT_SHORT = { 0: "None", 1: "Data", 2: "Compute", 3: "Unquoted costs", 4: "Reward short" } as const;

export const net = (t: TaskInput) => t.reward - t.dataCost - t.computeCost;

export function compare(a: TaskInput, b: TaskInput) {
  const netA = net(a);
  const netB = net(b);
  const better: 0 | 1 | 2 = netA > netB ? 0 : netB > netA ? 1 : 2;
  const gap = netA > netB ? netA - netB : netB - netA;
  // The task with the larger reward is not always the one that keeps more.
  const biggerReward: 0 | 1 | 2 = a.reward > b.reward ? 0 : b.reward > a.reward ? 1 : 2;
  return { netA, netB, gap, better, biggerReward, rewardTrap: biggerReward !== 2 && better !== 2 && biggerReward !== better };
}

export type Actuals = { rewardGot: bigint; data: bigint; compute: bigint; other: bigint };

/** Mirrors CasiqQuoteLedger._result: estimated net of the chosen task, actual net, biggest overrun and largest cost. */
export function settleResult(t: TaskInput, x: Actuals) {
  const estimated = net(t);
  const actual = x.rewardGot - x.data - x.compute - x.other;
  const over = (a: bigint, b: bigint) => (a > b ? a - b : 0n);
  const parts: [1 | 2 | 3 | 4, bigint][] = [
    [1, over(x.data, t.dataCost)],
    [2, over(x.compute, t.computeCost)],
    [3, x.other],
    [4, over(t.reward, x.rewardGot)],
  ];
  let cut: 0 | 1 | 2 | 3 | 4 = 0;
  let cutAmount = 0n;
  for (const [code, amount] of parts) if (amount > cutAmount) [cut, cutAmount] = [code, amount];
  let largest: 0 | 1 | 2 | 3 = 0;
  let top = 0n;
  for (const [code, amount] of [[1, x.data], [2, x.compute], [3, x.other]] as const) if (amount > top) [largest, top] = [code, amount];
  return { estimated, actual, delta: actual - estimated, cut, cutAmount, largest };
}

import { encodeFunctionData, type Abi } from "viem";
import { ERC20_ABI, LEDGER_ABI } from "@/lib/abi";
import type { CostLine } from "@/lib/quote/typed";

/* Calldata for every write the site offers. The dry runs show exactly these bytes; the wallet receives the same. */

export type TaskStruct = { reward: bigint; dataCost: bigint; computeCost: bigint; ref: `0x${string}` };
const L = LEDGER_ABI as Abi;
const enc = (functionName: string, args: readonly unknown[]) => encodeFunctionData({ abi: L, functionName, args } as never);

export const commitData = (asset: `0x${string}`, poster: `0x${string}`, a: TaskStruct, b: TaskStruct, chosen: number, windowSec: number) => enc("commitPair", [asset, poster, a, b, chosen, windowSec]);
export const payCostData = (id: bigint, component: number, provider: `0x${string}`, amount: bigint, evidence: `0x${string}`) => enc("payCost", [id, component, provider, amount, evidence]);
export const recordCostData = (line: CostLine, signerSig: `0x${string}`, providerSig: `0x${string}`) => enc("recordCost", [line, signerSig, providerSig]);
export const payRewardData = (id: bigint, amount: bigint, evidence: `0x${string}`) => enc("payReward", [id, amount, evidence]);
export const declareRewardData = (id: bigint, amount: bigint, evidence: `0x${string}`) => enc("declareReward", [id, amount, evidence]);
export const setReporterData = (id: bigint, reporter: `0x${string}`, allowed: boolean) => enc("setReporter", [id, reporter, allowed]);
export const settleData = (id: bigint) => enc("settle", [id]);
export const compareData = (a: TaskStruct, b: TaskStruct) => enc("compare", [a, b]);
export const approveData = (spender: `0x${string}`, amount: bigint) => encodeFunctionData({ abi: ERC20_ABI, functionName: "approve", args: [spender, amount] });
export const allowanceData = (owner: `0x${string}`, spender: `0x${string}`) => encodeFunctionData({ abi: ERC20_ABI, functionName: "allowance", args: [owner, spender] });

export const ZERO = "0x0000000000000000000000000000000000000000" as const;
export const ZERO32 = `0x${"0".repeat(64)}` as const;

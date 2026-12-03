import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeAbiParameters, encodeEventTopics, type Abi } from "viem";
import { compare, net, settleResult } from "./math";
import { formatAmount, parseAmount, pct } from "./units";
import { lineDigest, quoteHash, textHash } from "./typed";
import { decodeLedgerLog, summarise, type RawLog } from "./events";
import { LEDGER_ABI } from "../abi";

const U = (x: string) => parseAmount(x, 6)!;

test("the order's example: B keeps 50, A keeps 20, gap 30, the bigger reward is the trap", () => {
  const a = { reward: U("100"), dataCost: U("50"), computeCost: U("30") };
  const b = { reward: U("70"), dataCost: U("12"), computeCost: U("8") };
  const r = compare(a, b);
  assert.equal(r.netA, U("20"));
  assert.equal(r.netB, U("50"));
  assert.equal(r.gap, U("30"));
  assert.equal(r.better, 1);
  assert.equal(r.rewardTrap, true);
});

test("equal nets and negative nets", () => {
  const r = compare({ reward: 5n, dataCost: 3n, computeCost: 3n }, { reward: 1n, dataCost: 1n, computeCost: 1n });
  assert.equal(r.netA, -1n);
  assert.equal(r.netB, -1n);
  assert.equal(r.better, 2);
  assert.equal(r.gap, 0n);
  assert.equal(net({ reward: 0n, dataCost: 0n, computeCost: 0n }), 0n);
});

test("settle mirrors the contract: compute overrun, reward shortfall, nothing worse", () => {
  const t = { reward: U("70"), dataCost: U("12"), computeCost: U("8") };
  const s1 = settleResult(t, { rewardGot: U("70"), data: U("12"), compute: U("15"), other: U("1") });
  assert.equal(s1.estimated, U("50"));
  assert.equal(s1.actual, U("42"));
  assert.equal(s1.cut, 2);
  assert.equal(s1.cutAmount, U("7"));
  assert.equal(s1.largest, 2);
  const s2 = settleResult(t, { rewardGot: U("40"), data: U("13"), compute: 0n, other: 0n });
  assert.equal(s2.cut, 4);
  assert.equal(s2.cutAmount, U("30"));
  const s3 = settleResult(t, { rewardGot: U("70"), data: 0n, compute: 0n, other: 0n });
  assert.equal(s3.cut, 0);
  assert.equal(s3.largest, 0);
});

test("amount parsing is exact and refuses junk", () => {
  assert.equal(parseAmount("12.5", 6), 12_500_000n);
  assert.equal(parseAmount("0.000001", 6), 1n);
  assert.equal(parseAmount("0.0000001", 6), null);
  assert.equal(parseAmount("-1", 6), null);
  assert.equal(parseAmount("1e3", 6), null);
  assert.equal(parseAmount("1,000", 6), 1_000_000_000n);
  assert.equal(parseAmount("1", 18), 10n ** 18n);
  assert.equal(parseAmount("9".repeat(40), 0), null);
  assert.equal(formatAmount(12_500_000n, 6), "12.5");
  assert.equal(formatAmount(-30_000_000n, 6), "−30");
  assert.equal(formatAmount(1_234_567_000_000n, 6, 2), "1,234,567");
  assert.equal(formatAmount(1n, 18, 4), "0.000000000000000001");
  assert.equal(pct(1n, 4n), "25.0%");
  assert.equal(pct(1n, 0n), "—");
});

test("EIP-712 digest is stable and bound to ledger, chain and every field", () => {
  const ledger = "0x00000000000000000000000000000000000000c1" as const;
  const line = { quoteId: 1n, component: 2, provider: "0x00000000000000000000000000000000000000aa" as const, amount: 5n, evidence: textHash("inv-1"), salt: `0x${"11".repeat(32)}` as const };
  const d = lineDigest(ledger, line, 4663);
  assert.match(d, /^0x[0-9a-f]{64}$/);
  assert.notEqual(d, lineDigest(ledger, { ...line, amount: 6n }, 4663));
  assert.notEqual(d, lineDigest(ledger, line, 1));
  assert.notEqual(d, lineDigest("0x00000000000000000000000000000000000000c2", line, 4663));
  assert.equal(textHash(""), `0x${"0".repeat(64)}`);
});

test("quote hash changes with the choice", () => {
  const z = `0x${"0".repeat(40)}` as const;
  const t = { reward: 1n, dataCost: 0n, computeCost: 0n, ref: `0x${"0".repeat(64)}` as const };
  const base = { chainId: 4663, ledger: z, id: 1n, manager: z, asset: z, poster: z, a: t, b: t, chosen: 0 };
  assert.notEqual(quoteHash(base), quoteHash({ ...base, chosen: 1 }));
});

function log(eventName: string, args: Record<string, unknown>, block = 10): RawLog {
  const abi = LEDGER_ABI as Abi;
  const ev = abi.find((x) => x.type === "event" && x.name === eventName) as unknown as { inputs: { name: string; type: string; indexed?: boolean }[] };
  const topics = encodeEventTopics({ abi, eventName, args } as never) as string[];
  const nonIndexed = ev.inputs.filter((i) => !i.indexed);
  const data = encodeAbiParameters(nonIndexed as never, nonIndexed.map((i) => args[i.name]) as never);
  return { address: "0x00000000000000000000000000000000000000c1", topics, data, blockNumber: `0x${block.toString(16)}`, transactionHash: `0x${"ab".repeat(32)}`, logIndex: "0x0" };
}

test("events decode and summarise per quote", () => {
  const m = "0x00000000000000000000000000000000000000aa";
  const z = "0x0000000000000000000000000000000000000000";
  const logs = [
    log("QuoteCommitted", { id: 1n, manager: m, asset: z, poster: z, quoteHash: `0x${"01".repeat(32)}`, chosen: 1, netA: 20n, netB: 50n, settleBy: 99 }),
    log("QuoteCommitted", { id: 2n, manager: m, asset: z, poster: z, quoteHash: `0x${"02".repeat(32)}`, chosen: 0, netA: -5n, netB: 1n, settleBy: 99 }),
    log("CostRecorded", { id: 1n, line: 1, component: 1, kind: 1, provider: m, amount: 7n, evidence: `0x${"00".repeat(32)}`, signer: m, submittedBy: m }),
    log("ReporterSet", { id: 1n, reporter: m, allowed: true }),
    log("RewardRecorded", { id: 1n, line: 2, kind: 4, payer: m, amount: 70n, evidence: `0x${"00".repeat(32)}` }),
    log("QuoteSettled", { id: 1n, estimatedNet: 50n, actualNet: 63n, cut: 0, cutAmount: 0n, largest: 1, settledBy: m }),
  ];
  const events = logs.map(decodeLedgerLog);
  assert.ok(events.every(Boolean));
  const q = summarise(events.filter((e) => e !== null));
  assert.equal(q.length, 2);
  assert.equal(q[0].id, "2");
  assert.equal(q[1].lines, 2);
  assert.equal(q[1].settled?.actualNet, "63");
  assert.equal(q[1].reporters.length, 1);
  assert.equal(q[0].netA, "-5");
  assert.equal(decodeLedgerLog({ ...logs[0], topics: [`0x${"00".repeat(32)}`] }), null);
});

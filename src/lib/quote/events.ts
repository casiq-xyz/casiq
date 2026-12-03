import { decodeEventLog, type Abi } from "viem";
import { LEDGER_ABI } from "@/lib/abi";

/* Ledger events -> plain records for the quote list and the quote report. Pure: tests feed it encoded logs. */

export type RawLog = { address: string; topics: string[]; data: string; blockNumber: string; transactionHash: string; logIndex: string };

export type Committed = { kind: "committed"; id: string; manager: string; asset: string; poster: string; quoteHash: string; chosen: number; netA: string; netB: string; settleBy: number; block: number; tx: string };
export type Cost = { kind: "cost"; id: string; line: number; component: number; lineKind: number; provider: string; amount: string; evidence: string; signer: string; submittedBy: string; block: number; tx: string };
export type Reward = { kind: "reward"; id: string; line: number; lineKind: number; payer: string; amount: string; evidence: string; block: number; tx: string };
export type Reporter = { kind: "reporter"; id: string; reporter: string; allowed: boolean; block: number; tx: string };
export type Settled = { kind: "settled"; id: string; estimatedNet: string; actualNet: string; cut: number; cutAmount: string; largest: number; settledBy: string; block: number; tx: string };
export type LedgerEvent = Committed | Cost | Reward | Reporter | Settled;

/** Line kinds (contract constants PAID, SIGNED, CONFIRMED, DECLARED). */
export const LINE_KIND = { 1: "Paid through the ledger", 2: "Signed by manager or reporter", 3: "Signed and co-signed by the provider", 4: "Declared by the manager" } as const;
export const LINE_KIND_SHORT = { 1: "Paid", 2: "Signed", 3: "Confirmed", 4: "Declared" } as const;

const s = (v: unknown) => (typeof v === "bigint" ? v.toString() : String(v));

export function decodeLedgerLog(log: RawLog): LedgerEvent | null {
  let d: { eventName: string; args: Record<string, unknown> };
  try {
    d = decodeEventLog({ abi: LEDGER_ABI as Abi, data: log.data as `0x${string}`, topics: log.topics as [`0x${string}`, ...`0x${string}`[]] }) as never;
  } catch {
    return null;
  }
  const block = Number(BigInt(log.blockNumber));
  const tx = log.transactionHash;
  const a = d.args;
  switch (d.eventName) {
    case "QuoteCommitted":
      return { kind: "committed", id: s(a.id), manager: s(a.manager), asset: s(a.asset), poster: s(a.poster), quoteHash: s(a.quoteHash), chosen: Number(a.chosen), netA: s(a.netA), netB: s(a.netB), settleBy: Number(a.settleBy), block, tx };
    case "CostRecorded":
      return { kind: "cost", id: s(a.id), line: Number(a.line), component: Number(a.component), lineKind: Number(a.kind), provider: s(a.provider), amount: s(a.amount), evidence: s(a.evidence), signer: s(a.signer), submittedBy: s(a.submittedBy), block, tx };
    case "RewardRecorded":
      return { kind: "reward", id: s(a.id), line: Number(a.line), lineKind: Number(a.kind), payer: s(a.payer), amount: s(a.amount), evidence: s(a.evidence), block, tx };
    case "ReporterSet":
      return { kind: "reporter", id: s(a.id), reporter: s(a.reporter), allowed: Boolean(a.allowed), block, tx };
    case "QuoteSettled":
      return { kind: "settled", id: s(a.id), estimatedNet: s(a.estimatedNet), actualNet: s(a.actualNet), cut: Number(a.cut), cutAmount: s(a.cutAmount), largest: Number(a.largest), settledBy: s(a.settledBy), block, tx };
    default:
      return null;
  }
}

export type QuoteSummary = Committed & { lines: number; settled: Settled | null; reporters: string[] };

/** Groups events by quote id, newest quote first. */
export function summarise(events: LedgerEvent[]): QuoteSummary[] {
  const map = new Map<string, QuoteSummary>();
  for (const e of events) if (e.kind === "committed") map.set(e.id, { ...e, lines: 0, settled: null, reporters: [] });
  for (const e of events) {
    const q = map.get(e.id);
    if (!q) continue;
    if (e.kind === "cost" || e.kind === "reward") q.lines += 1;
    if (e.kind === "settled") q.settled = e;
    if (e.kind === "reporter") q.reporters = e.allowed ? [...new Set([...q.reporters, e.reporter.toLowerCase()])] : q.reporters.filter((r) => r !== e.reporter.toLowerCase());
  }
  return [...map.values()].sort((x, y) => Number(BigInt(y.id) - BigInt(x.id)));
}

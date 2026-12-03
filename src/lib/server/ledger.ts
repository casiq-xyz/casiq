import "server-only";
import { encodeEventTopics, type Abi } from "viem";
import { CONTRACTS, ledgerLive } from "@/config/contracts";
import { LEDGER_ABI } from "@/lib/abi";
import { scanBack } from "@/lib/logscan";
import { decodeLedgerLog, summarise, type LedgerEvent, type QuoteSummary } from "@/lib/quote/events";
import { headBlock, logReader, memo, type RawLog } from "@/lib/server/chainread";

/*
 * Every event of CasiqQuoteLedger since its deployment block, read newest first in windows the node accepts (src/lib/logscan.ts),
 * kept for 15 s and refreshed by one request at a time. The answer says exactly which blocks were read.
 */

export type LedgerView = {
  deployed: boolean;
  events: LedgerEvent[];
  quotes: QuoteSummary[];
  counts: Record<string, number>;
  scanned: { from: number; to: number; gaps: [number, number][]; stopped: boolean } | null;
  readAt: number;
};

const NAMES = ["QuoteCommitted", "CostRecorded", "RewardRecorded", "ReporterSet", "QuoteSettled"] as const;

const read = memo<LedgerView>(15_000, async () => {
  if (!ledgerLive()) return { deployed: false, events: [], quotes: [], counts: {}, scanned: null, readAt: Date.now() };
  const head = await headBlock();
  const topics = NAMES.map((n) => (encodeEventTopics({ abi: LEDGER_ABI as Abi, eventName: n } as never) as string[])[0]);
  const r = await scanBack<RawLog>(logReader({ address: CONTRACTS.ledger, topics: [topics] }), Math.max(0, CONTRACTS.block), head, { maxCalls: 40 });
  const events = r.logs
    .sort((a, b) => Number(BigInt(a.blockNumber) - BigInt(b.blockNumber)) || Number(BigInt(a.logIndex) - BigInt(b.logIndex)))
    .map(decodeLedgerLog)
    .filter((e): e is LedgerEvent => e !== null);
  const counts: Record<string, number> = {};
  for (const e of events) counts[e.kind] = (counts[e.kind] ?? 0) + 1;
  return { deployed: true, events, quotes: summarise(events), counts, scanned: { from: r.fromBlock, to: r.toBlock, gaps: r.gaps, stopped: r.stopped }, readAt: Date.now() };
});

export const ledgerView = () => read("all");

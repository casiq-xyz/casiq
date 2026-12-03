import { BRAND, CHAIN, TOKEN, hasGithub } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAME, ledgerLive, sourceVerified } from "@/config/contracts";
import { allowPublic, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { ledgerView } from "@/lib/server/ledger";
import { headBlock, rpcBatch } from "@/lib/server/chainread";
import { ok } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/*
 * GET /api/proof — what anyone can check about this deployment in one request: chain id answered by the RPC, latest block,
 * the contract address with whether code is there, event counts from the contract's own logs, the token address, the build's
 * commit. Linked from llms.txt and the footer.
 */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "proof", 20, 600))) return tooMany();
  let chainId: number | null = null;
  let latest: number | null = null;
  let code: boolean | null = null;
  try {
    latest = await headBlock();
    const r = await rpcBatch<string>([
      { method: "eth_chainId", params: [] },
      { method: "eth_getCode", params: [ledgerLive() ? CONTRACTS.ledger : "0x0000000000000000000000000000000000000000", "latest"] },
    ]);
    chainId = typeof r[0] === "string" ? Number(BigInt(r[0])) : null;
    code = ledgerLive() ? typeof r[1] === "string" && r[1].length > 2 : null;
  } catch {
    // reported as null below
  }
  let events: Record<string, number> | null = null;
  let quotes: number | null = null;
  let settled: number | null = null;
  let scanned: unknown = null;
  try {
    const v = await ledgerView();
    events = v.deployed ? v.counts : null;
    quotes = v.deployed ? v.quotes.length : null;
    settled = v.deployed ? v.quotes.filter((q) => q.settled).length : null;
    scanned = v.scanned;
  } catch {
    // left null
  }
  return ok(
    {
      site: BRAND.url,
      chain: { name: CHAIN.name, expectedChainId: CHAIN.id, chainIdFromRpc: chainId, latestBlock: latest, explorer: CHAIN.explorer },
      contracts: {
        [CONTRACT_NAME]: ledgerLive()
          ? { address: CONTRACTS.ledger, deployBlock: CONTRACTS.block, deployTx: CONTRACTS.tx || null, hasCode: code, sourceVerified: sourceVerified(), explorer: `${CHAIN.explorer}/address/${CONTRACTS.ledger}` }
          : { address: null, status: "not deployed yet" },
      },
      events,
      quotesCommitted: quotes,
      quotesSettled: settled,
      logScan: scanned,
      token: { symbol: BRAND.symbol, address: TOKEN.isLive ? BRAND.ca : null, status: TOKEN.isLive ? "live" : "TBA" },
      source: { repository: hasGithub ? BRAND.github : null },
      commit: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.NEXT_PUBLIC_COMMIT ?? null,
      readAt: Date.now(),
    },
    10,
  );
}

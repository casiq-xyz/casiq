import { CONTRACTS, ledgerLive } from "@/config/contracts";
import { LEDGER_ABI } from "@/lib/abi";
import { allowPublic, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { ledgerView } from "@/lib/server/ledger";
import { reads } from "@/lib/server/chainread";
import { bad, fail, ok } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/*
 * GET /api/quotes            every quote pair committed to CasiqQuoteLedger (from its events), newest first, with line counts
 *                            and settlement, plus which blocks were read.
 * GET /api/quotes?id=<n>     one quote: getQuote() and report() read from the contract now, and its events (lines with tx hashes).
 * Without a ledger address (a build with none configured) both answer { deployed: false }.
 */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "quotes", 40, 900))) return tooMany();
  const idText = new URL(request.url).searchParams.get("id");
  if (!ledgerLive()) return ok({ deployed: false, ledger: null, quotes: [], note: "CasiqQuoteLedger is not deployed yet." });
  try {
    const view = await ledgerView();
    if (idText === null) {
      return ok({ deployed: true, ledger: CONTRACTS.ledger, quotes: view.quotes, counts: view.counts, scanned: view.scanned, readAt: view.readAt });
    }
    if (!/^\d{1,12}$/.test(idText) || idText === "0") return bad("id must be a quote number.");
    const id = BigInt(idText);
    const [q, r] = await reads([
      { to: CONTRACTS.ledger, abi: LEDGER_ABI, fn: "getQuote", args: [id] },
      { to: CONTRACTS.ledger, abi: LEDGER_ABI, fn: "report", args: [id] },
    ]);
    if (q.kind === "revert") return ok({ deployed: true, ledger: CONTRACTS.ledger, id: idText, found: false }, 5);
    if (q.kind !== "ok" || r.kind !== "ok") return fail(new Error("read failed"));
    const events = view.events.filter((e) => e.id === idText);
    return ok({ deployed: true, ledger: CONTRACTS.ledger, id: idText, found: true, quote: q.value, report: r.value, events, scanned: view.scanned, readAt: Date.now() }, 5);
  } catch (e) {
    return fail(e);
  }
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { CHAIN, shortAddress } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAME } from "@/config/contracts";
import { assetOf } from "@/config/dex";
import { CUT_SHORT } from "@/lib/quote/math";
import type { QuoteSummary } from "@/lib/quote/events";
import { formatAmount } from "@/lib/quote/units";
import { useJson } from "@/lib/useJson";
import { useWallet } from "@/components/wallet/WalletProvider";

type ListAnswer = { deployed: boolean; quotes: QuoteSummary[]; scanned?: { from: number; to: number; gaps: [number, number][]; stopped: boolean } | null; readAt?: number; note?: string };

export function QuoteList() {
  const { data, error } = useJson<ListAnswer>("/api/quotes", 30_000);
  const { address } = useWallet();
  const [mine, setMine] = useState(false);
  if (error && !data) return <p className="note bad">{error}</p>;
  if (!data) return <p className="note">Reading the ledger&apos;s events…</p>;
  if (!data.deployed)
    return (
      <div className="card pad grid gap-3 grid-cols-1" data-testid="quotes-empty">
        <p className="display h-card">No ledger yet</p>
        <p className="small max-w-[640px]">
          {CONTRACT_NAME} is not deployed on {CHAIN.name} yet, so no quote exists on chain and none is shown here. Nothing on this page is made up: once it is deployed, every committed pair appears here from the contract&apos;s own events. The comparison already works.
        </p>
        <Link href="/compare" className="btn solid w-fit">
          Compare two tasks
        </Link>
      </div>
    );
  const list = data.quotes.filter((q) => !mine || (address && q.manager.toLowerCase() === address.toLowerCase()));
  const gaps = data.scanned?.gaps.length ?? 0;
  return (
    <div className="grid gap-5 grid-cols-1">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="seg" role="group" aria-label="Filter">
          <button type="button" aria-pressed={!mine} onClick={() => setMine(false)}>
            All
          </button>
          <button type="button" aria-pressed={mine} onClick={() => setMine(true)} disabled={!address} title={address ? "" : "Connect a wallet to filter"}>
            Mine
          </button>
        </div>
        <p className="tiny">
          {data.quotes.length} quote{data.quotes.length === 1 ? "" : "s"} from{" "}
          <a className="link-u" href={`${CHAIN.explorer}/address/${CONTRACTS.ledger}?tab=logs`} target="_blank" rel="noreferrer">
            {CONTRACT_NAME} events
          </a>
          {data.scanned ? `, blocks ${data.scanned.from.toLocaleString("en-US")}–${data.scanned.to.toLocaleString("en-US")}` : ""}
          {gaps ? ` (${gaps} range${gaps === 1 ? "" : "s"} not read yet: the list may be incomplete)` : ""}.
        </p>
      </div>
      {list.length === 0 ? (
        <p className="note" data-testid="quotes-none">
          {mine ? "This wallet has not committed a quote yet." : "No quote has been committed yet."}{" "}
          <Link className="link-u" href="/compare">
            Commit the first one
          </Link>
          .
        </p>
      ) : (
        <div className="card tbl-wrap">
          <table className="tbl stack t-quotes" data-testid="quotes-table">
            <thead>
              <tr>
                <th>Quote</th>
                <th>Manager</th>
                <th>Chose</th>
                <th className="r">Quoted net A / B</th>
                <th>Lines</th>
                <th>Status</th>
                <th>Block</th>
              </tr>
            </thead>
            <tbody>
              {list.map((q) => {
                const a = assetOf(q.asset);
                const d = a?.decimals ?? 18;
                const sym = a?.symbol ?? "units";
                return (
                  <tr key={q.id}>
                    <td>
                      <Link className="link-u num text-[22px]" href={`/quotes/${q.id}`}>
                        #{q.id}
                      </Link>
                    </td>
                    <td className="mono">{shortAddress(q.manager)}</td>
                    <td>Task {q.chosen ? "B" : "A"}</td>
                    <td className="r mono">
                      {formatAmount(BigInt(q.netA), d, 4)} / {formatAmount(BigInt(q.netB), d, 4)} {sym}
                    </td>
                    <td>{q.lines}</td>
                    <td>
                      {q.settled ? (
                        <span className="chip up acc">
                          Settled · net {formatAmount(BigInt(q.settled.actualNet), d, 4)} · cut: {CUT_SHORT[q.settled.cut as keyof typeof CUT_SHORT] ?? "?"}
                        </span>
                      ) : (
                        <span className="chip up">Open</span>
                      )}
                    </td>
                    <td className="mono">
                      <a className="link-u" href={`${CHAIN.explorer}/tx/${q.tx}`} target="_blank" rel="noreferrer">
                        {q.block.toLocaleString("en-US")}
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

"use client";

import { explorerTx } from "@/config/brand";
import type { TxState } from "@/components/app/useTx";

/* What a write is doing right now, in words, with the explorer link once there is a hash. */
export function TxStatus({ state, done }: { state: TxState; done?: React.ReactNode }) {
  if (state.s === "idle") return null;
  if (state.s === "wallet") return <p className="note" data-testid="tx-state">Estimating gas on the site, then confirm in your wallet…</p>;
  if (state.s === "error")
    return (
      <p className="note bad" role="alert" data-testid="tx-state">
        {state.message}
      </p>
    );
  if (state.s === "pending")
    return (
      <p className={`note ${state.slow ? "warn" : ""}`} data-testid="tx-state">
        Sent{" "}
        <a className="link-u mono" href={explorerTx(state.hash)} target="_blank" rel="noreferrer">
          {state.hash.slice(0, 12)}…
        </a>
        , waiting for the block.
        {state.slow ? " No receipt after 60 s: the wallet may not have broadcast it. Check the wallet's activity tab, and the explorer link." : ""}
      </p>
    );
  return (
    <div className={`note ${state.ok ? "good" : "bad"}`} data-testid="tx-state">
      {state.ok ? "Confirmed" : "Reverted"} in block {state.block.toLocaleString("en-US")} ·{" "}
      <a className="link-u mono" href={explorerTx(state.hash)} target="_blank" rel="noreferrer">
        {state.hash.slice(0, 12)}…
      </a>
      {state.ok && done ? <div className="mt-2">{done}</div> : null}
    </div>
  );
}

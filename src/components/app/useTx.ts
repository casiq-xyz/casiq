"use client";

import { useCallback, useRef, useState } from "react";
import { useWallet } from "@/components/wallet/WalletProvider";
import { explain, waitForReceipt, type ReceiptLog } from "@/lib/client";

export type TxState =
  | { s: "idle" }
  | { s: "wallet" }
  | { s: "pending"; hash: string; slow: boolean }
  | { s: "done"; hash: string; ok: boolean; logs: ReceiptLog[]; block: number }
  | { s: "error"; message: string };

/*
 * One write at a time: the wallet provider estimates gas and EIP-1559 fees on the site's own read path and checks the balance
 * (gas plus any ETH sent) before the wallet opens; a refusal is explained in plain words. After 60 s without a receipt the
 * state says the wallet may not have broadcast the transaction.
 */
export function useTx() {
  const wallet = useWallet();
  const [state, setState] = useState<TxState>({ s: "idle" });
  const busy = useRef(false);
  const run = useCallback(
    async (tx: { to: string; data: string; value?: bigint }) => {
      if (busy.current) return null;
      busy.current = true;
      setState({ s: "wallet" });
      let hash = "";
      let timer: ReturnType<typeof setTimeout> | null = null;
      try {
        hash = await wallet.sendTransaction(tx);
        setState({ s: "pending", hash, slow: false });
        timer = setTimeout(() => setState((st) => (st.s === "pending" && st.hash === hash ? { ...st, slow: true } : st)), 60_000);
        const r = await waitForReceipt(hash, 300_000);
        setState({ s: "done", hash, ok: r.ok, logs: r.logs, block: r.blockNumber });
        return r.ok ? r : null;
      } catch (e) {
        setState({ s: "error", message: explain(e) });
        return null;
      } finally {
        if (timer) clearTimeout(timer);
        busy.current = false;
      }
    },
    [wallet],
  );
  const reset = useCallback(() => setState({ s: "idle" }), []);
  return { state, run, reset };
}

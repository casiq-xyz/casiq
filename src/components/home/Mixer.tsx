"use client";

import { useEffect, useRef, useState } from "react";
import { CHAIN } from "@/config/brand";
import { CONTRACT_NAME, ledgerLive } from "@/config/contracts";
import { useChain, gwei } from "@/components/site/useChain";

/*
 * The reference's mixer board, wired to the chain: the equaliser bars are the real base fee of the last blocks, the split-flap
 * digits are the latest block number (they turn when it changes), the LEDs say which reads answered. Nothing is invented: a
 * missing read shows a dash.
 */
export function Mixer() {
  const { data, error } = useChain();
  const fees = data?.baseFees ?? [];
  // Bars span the lowest to the highest base fee in the window (the axis is relative; the range is printed under it).
  const vals = fees.map((f) => Number(BigInt(f.wei)));
  const lo = vals.length ? Math.min(...vals) : 0;
  const hi = vals.length ? Math.max(...vals) : 0;
  const h = (v: number) => (hi > lo ? 12 + ((v - lo) / (hi - lo)) * 88 : 50);
  const block = data?.block ? String(data.block) : "";
  const prev = useRef("");
  const [turn, setTurn] = useState<boolean[]>([]);
  useEffect(() => {
    if (!block) return;
    const was = prev.current;
    setTurn([...block].map((d, i) => was[i] !== d));
    prev.current = block;
  }, [block]);
  const leds = [Boolean(data?.block), Boolean(data?.gasPriceWei), Boolean(data?.ethUsd), Boolean(data?.usdg?.hasCode), ledgerLive() && Boolean(data?.ledgerCode)];
  return (
    <div className="card overflow-hidden" data-testid="mixer">
      <div className="mixer-top">
        <span>{CHAIN.name} · chain {CHAIN.id}</span>
        <span className="leds" title="block · gas · ETH/USD · USDG · ledger">
          {leds.map((on, i) => (
            <span key={i} className={on ? "on" : ""} style={{ animationDelay: `${i * 0.2}s` }} />
          ))}
        </span>
      </div>
      <div className="grid gap-8 px-5 py-8 md:grid-cols-2 grid-cols-1">
        <div className="grid gap-3 grid-cols-1">
          <p className="label-up">Base fee, last {fees.length || "—"} blocks</p>
          <div className="eq" role="img" aria-label={fees.length ? `Base fees from ${gwei(fees[0].wei)} to ${gwei(fees[fees.length - 1].wei)} gwei` : "Base fees not read yet"}>
            {fees.length
              ? fees.map((f) => <span key={f.block} title={`block ${f.block}: ${gwei(f.wei)} gwei`} style={{ height: `${h(Number(BigInt(f.wei)))}%` }} />)
              : Array.from({ length: 16 }, (_, i) => <span key={i} style={{ height: "6%", opacity: 0.3 }} />)}
          </div>
          <p className="tiny">{fees.length ? `Low ${gwei(String(lo))} to high ${gwei(String(hi))} gwei, block ${fees[0].block.toLocaleString("en-US")} to ${fees[fees.length - 1].block.toLocaleString("en-US")}.` : ""}</p>
          <p className="cmd">
            <b>gas</b> {gwei(data?.gasPriceWei)} gwei<span className="caret" />
          </p>
        </div>
        <div className="grid content-center gap-4 grid-cols-1">
          <p className="label-up text-center">Latest block</p>
          <div className="flap" data-testid="mixer-block" aria-label={block ? `Block ${block}` : "Block not read yet"}>
            {(block || "--------").split("").map((d, i) => (
              <span key={`${i}-${d}`} className={turn[i] ? "turn" : ""} aria-hidden="true">
                {d}
              </span>
            ))}
          </div>
          <p className="tiny text-center">
            {data?.ethUsd ? `ETH/USD ${data.ethUsd.price.toLocaleString("en-US", { maximumFractionDigits: 2 })} (Chainlink)` : "ETH/USD —"} · {CONTRACT_NAME}: {ledgerLive() ? (data?.ledgerCode ? "code found" : "checking") : "not deployed yet"}
          </p>
          {error && !data ? <p className="tiny warn text-center">The chain could not be read right now: {error}</p> : null}
        </div>
      </div>
    </div>
  );
}

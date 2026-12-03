"use client";

import { useEffect, useState } from "react";

/* The reference's process scene: four steps, the selected one in the core; chips float on orbits, the squiggle line runs. */
const STEPS = [
  { t: "Compare", w: "A vs B", s: "Reward, data price and compute estimate for both tasks; net and gap as you type.", chips: ["reward", "data", "compute", "net"] },
  { t: "Commit", w: "On chain", s: "Both quotes and the task taken, in one transaction, before the agent starts.", chips: ["commitPair", "quote hash", "chosen", "block time"] },
  { t: "Record", w: "Real costs", s: "Paid through the ledger, or invoices signed with EIP-712 and co-signed by the provider.", chips: ["paid", "signed", "confirmed", "reward"] },
  { t: "Settle", w: "Est vs act", s: "The contract computes actual net and what cut the margin, and stores it for good.", chips: ["settle()", "actual net", "cut", "largest cost"] },
];
const SPOTS = [
  { left: "12%", top: "18%" },
  { left: "74%", top: "14%" },
  { left: "8%", top: "70%" },
  { left: "72%", top: "74%" },
];

export function Process() {
  const [on, setOn] = useState(0);
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (!auto || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") setOn((n) => (n + 1) % STEPS.length);
    }, 4200);
    return () => clearInterval(t);
  }, [auto]);
  const s = STEPS[on];
  return (
    <div className="grid gap-4 grid-cols-1">
      <div className="card scene" aria-live="polite">
        <svg className="squiggle" viewBox="0 0 1200 420" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 300 C 160 120, 320 380, 480 220 S 760 60, 900 240 S 1100 360, 1200 140" />
        </svg>
        <span className="blob" aria-hidden="true" />
        <span className="shape" style={{ left: "84%", top: "40%", background: "rgba(204,255,0,.25)" }} aria-hidden="true" />
        <span className="shape" style={{ left: "26%", top: "58%", background: "rgba(255,255,255,.08)", animationDelay: "-2s" }} aria-hidden="true" />
        {s.chips.map((c, n) => (
          <span key={`${on}-${c}`} className="chipf" style={{ ...SPOTS[n], animationDelay: `${-n * 0.9}s` }}>
            {c}
          </span>
        ))}
        <div className="core">
          <div>
            <p className="w">{s.w}</p>
            <p className="s">{s.s}</p>
          </div>
        </div>
      </div>
      <div className="steps" role="group" aria-label="Steps">
        {STEPS.map((x, n) => (
          <button
            key={x.t}
            type="button"
            aria-pressed={on === n}
            onClick={() => {
              setAuto(false);
              setOn(n);
            }}
          >
            <span className="t">
              {x.t} <em>{String(n + 1).padStart(2, "0")}</em>
            </span>
            <p>{x.s}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { decodeEventLog, decodeFunctionResult, isAddress, type Abi } from "viem";
import { CHAIN } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAME, ledgerLive } from "@/config/contracts";
import { ASSETS, type AssetDef } from "@/config/dex";
import { LEDGER_ABI } from "@/lib/abi";
import { rpcCall } from "@/lib/client";
import { commitData, compareData, ZERO, type TaskStruct } from "@/lib/quote/calls";
import { compare as compareTasks, type TaskInput } from "@/lib/quote/math";
import { textHash } from "@/lib/quote/typed";
import { formatAmount, parseAmount } from "@/lib/quote/units";
import { useChain } from "@/components/site/useChain";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";
import { StackBar, Legend } from "@/components/app/Bars";
import { TxStatus } from "@/components/app/TxStatus";
import { useTx } from "@/components/app/useTx";

type Form = { reward: string; data: string; compute: string; ref: string };
const EXAMPLE: [Form, Form] = [
  { reward: "100", data: "50", compute: "30", ref: "Task A: example" },
  { reward: "70", data: "12", compute: "8", ref: "Task B: example" },
];
const WINDOWS = [
  { sec: 3600, label: "1 hour" },
  { sec: 86400, label: "1 day" },
  { sec: 7 * 86400, label: "7 days" },
  { sec: 30 * 86400, label: "30 days" },
];

function toTask(f: Form, d: number): TaskInput | null {
  const r = parseAmount(f.reward || "0", d);
  const a = parseAmount(f.data || "0", d);
  const c = parseAmount(f.compute || "0", d);
  return r === null || a === null || c === null ? null : { reward: r, dataCost: a, computeCost: c };
}

export function Compare() {
  const [assetId, setAssetId] = useState<AssetDef["id"]>("usdg");
  const asset = ASSETS.find((a) => a.id === assetId)!;
  const [forms, setForms] = useState<[Form, Form]>(EXAMPLE);
  const [edited, setEdited] = useState(false);
  const chain = useChain();
  const set = (i: 0 | 1, k: keyof Form, v: string) => {
    setEdited(true);
    setForms((f) => {
      const n = [...f] as [Form, Form];
      n[i] = { ...n[i], [k]: v };
      return n;
    });
  };
  const A = toTask(forms[0], asset.decimals);
  const B = toTask(forms[1], asset.decimals);
  const r = A && B ? compareTasks(A, B) : null;
  const scale = A && B ? [A.reward, B.reward, A.dataCost + A.computeCost, B.dataCost + B.computeCost].reduce((m, v) => (v > m ? v : m), 0n) : 0n;
  const fmt = (v: bigint) => `${formatAmount(v, asset.decimals, asset.decimals === 18 ? 6 : 4)} ${asset.symbol}`;
  const usd = (v: bigint) => (asset.id === "eth" && chain.data?.ethUsd ? ` ≈ $${((Number(v) / 1e18) * chain.data.ethUsd.price).toLocaleString("en-US", { maximumFractionDigits: 2 })}` : "");

  return (
    <div className="grid gap-10 grid-cols-1">
      <div className="flex flex-wrap items-center justify-between gap-4" data-reveal="">
        <div className="seg" role="group" aria-label="Quote asset">
          {ASSETS.map((a) => (
            <button key={a.id} type="button" aria-pressed={a.id === assetId} onClick={() => setAssetId(a.id)} data-testid={`asset-${a.id}`}>
              {a.symbol}
            </button>
          ))}
        </div>
        <p className="tiny">
          {asset.id === "usdg" ? "USDG on Robinhood Chain, 6 decimals (0x5fc5…d168)." : `Native ETH, 18 decimals.${chain.data?.ethUsd ? ` Chainlink ETH/USD ${chain.data.ethUsd.price.toLocaleString("en-US", { maximumFractionDigits: 2 })}, updated ${new Date(chain.data.ethUsd.updatedAt * 1000).toISOString().slice(11, 16)} UTC.` : ""}`}
        </p>
      </div>
      {!edited ? (
        <p className="note" data-testid="example-note">
          Prefilled with a worked example of the arithmetic: task A pays 100 and needs 80 for data and compute, task B pays 70 and needs 20. Replace the numbers with your own; nothing here is a past job or a real run.
        </p>
      ) : null}

      <div className="tasks">
        {([0, 1] as const).map((i) => {
          const t = i === 0 ? A : B;
          const n = t ? t.reward - t.dataCost - t.computeCost : null;
          const best = r && r.better === i;
          return (
            <div key={i} className={`card pad task ${best ? "best" : ""}`} data-testid={`task-${i ? "b" : "a"}`} data-reveal="" style={{ "--delay": `${i * 120}ms` } as React.CSSProperties}>
              <div className="flex items-center justify-between">
                <span className="display h-card">Task {i ? "B" : "A"}</span>
                {best ? <span className="chip acc up">Keeps more</span> : r && r.better === 2 ? <span className="chip up">Same net</span> : null}
              </div>
              <div className="mt-6 grid gap-4 grid-cols-1">
                {(["reward", "data", "compute"] as const).map((k) => {
                  const bad = parseAmount(forms[i][k] || "0", asset.decimals) === null;
                  return (
                    <label key={k} className="field">
                      <span>{k === "reward" ? "Reward offered" : k === "data" ? "Data price" : "Compute estimate"} ({asset.symbol})</span>
                      <input className={`inp ${bad ? "bad" : ""}`} inputMode="decimal" value={forms[i][k]} onChange={(e) => set(i, k, e.target.value)} data-testid={`in-${i ? "b" : "a"}-${k}`} aria-invalid={bad} />
                    </label>
                  );
                })}
                <label className="field">
                  <span>Task reference (job id, link or brief; only its hash goes on chain)</span>
                  <input className="inp" value={forms[i].ref} onChange={(e) => set(i, "ref", e.target.value)} maxLength={300} />
                </label>
              </div>
              <hr className="rule my-6" />
              <p className="label-up">Net after data and compute</p>
              <p className={`big mt-2 ${n !== null && n < 0n ? "bad" : ""}`} data-testid={`net-${i ? "b" : "a"}`}>
                {n === null ? "—" : fmt(n)}
              </p>
              <p className="tiny mt-1">{n !== null ? usd(n) : "Check the amounts: plain numbers, up to the asset's decimals."}</p>
            </div>
          );
        })}
      </div>

      {r && A && B ? (
        <div className="card pad grid gap-6 grid-cols-1" data-reveal="">
          <div className="verdict">
            <div>
              <p className="kicker">Verdict</p>
              <p className="display h-card mt-3" data-testid="verdict">
                {r.better === 2 ? "Both keep the same" : `Task ${r.better ? "B" : "A"} keeps ${fmt(r.gap)} more`}
              </p>
              {r.rewardTrap ? (
                <p className="small mt-2" data-testid="reward-trap">
                  The larger reward (task {r.biggerReward ? "B" : "A"}) leaves less after data and compute.
                </p>
              ) : null}
            </div>
            <ContractCheck a={A} b={B} netA={r.netA} netB={r.netB} />
          </div>
          <div className="stackbar">
            <StackBar label="A" reward={A.reward} data={A.dataCost} compute={A.computeCost} scale={scale} decimals={asset.decimals} testid="bar-a" />
            <StackBar label="B" reward={B.reward} data={B.dataCost} compute={B.computeCost} scale={scale} decimals={asset.decimals} testid="bar-b" />
          </div>
          <Legend />
        </div>
      ) : null}

      {A && B && r ? <CommitPanel asset={asset} a={A} b={B} refs={[forms[0].ref, forms[1].ref]} better={r.better} /> : null}
    </div>
  );
}

/* Once the ledger is deployed, the same two tasks go through the contract's compare() by eth_call and both answers are shown. */
function ContractCheck({ a, b, netA, netB }: { a: TaskInput; b: TaskInput; netA: bigint; netB: bigint }) {
  const [res, setRes] = useState<{ ok: boolean; text: string } | null>(null);
  const key = `${a.reward}-${a.dataCost}-${a.computeCost}-${b.reward}-${b.dataCost}-${b.computeCost}`;
  useEffect(() => {
    if (!ledgerLive()) return;
    let off = false;
    const t = setTimeout(async () => {
      try {
        const z = `0x${"0".repeat(64)}` as const;
        const raw = await rpcCall<`0x${string}`>("eth_call", [{ to: CONTRACTS.ledger, data: compareData({ ...a, ref: z }, { ...b, ref: z }) }, "latest"]);
        const [cA, cB] = decodeFunctionResult({ abi: LEDGER_ABI as Abi, functionName: "compare", data: raw }) as unknown as [bigint, bigint];
        if (!off) setRes({ ok: cA === netA && cB === netB, text: cA === netA && cB === netB ? "The contract's compare() returns the same nets." : "The contract returned different nets: do not commit." });
      } catch {
        if (!off) setRes({ ok: false, text: "Could not reach the contract to cross-check right now." });
      }
    }, 500);
    return () => {
      off = true;
      clearTimeout(t);
    };
  }, [key, a, b, netA, netB]);
  if (!ledgerLive()) return <span className="chip up" data-testid="contract-check">Browser math · {CONTRACT_NAME} not deployed yet</span>;
  if (!res) return <span className="chip up">Checking against the contract…</span>;
  return (
    <span className={`chip up ${res.ok ? "acc" : "warn"}`} data-testid="contract-check" title={res.text}>
      {res.ok ? "Contract agrees" : "Check failed"}
    </span>
  );
}

function CommitPanel({ asset, a, b, refs, better }: { asset: AssetDef; a: TaskInput; b: TaskInput; refs: [string, string]; better: 0 | 1 | 2 }) {
  const wallet = useWallet();
  const { open } = useWalletModal();
  const tx = useTx();
  // Defaults to the task that keeps more; a manual pick holds until the numbers change which one that is.
  const [pick, setPick] = useState<{ for: number; v: 0 | 1 } | null>(null);
  const chosen: 0 | 1 = pick && pick.for === better ? pick.v : better === 1 ? 1 : 0;
  const setChosen = (v: 0 | 1) => setPick({ for: better, v });
  const [poster, setPoster] = useState("");
  const [win, setWin] = useState(WINDOWS[2].sec);
  const [dry, setDry] = useState(false);
  const [newId, setNewId] = useState<string | null>(null);
  const posterOk = poster.trim() === "" || isAddress(poster.trim());
  const ta: TaskStruct = { ...a, ref: textHash(refs[0]) };
  const tb: TaskStruct = { ...b, ref: textHash(refs[1]) };
  const data = useMemo(() => (posterOk ? commitData(asset.address as `0x${string}`, (poster.trim() || ZERO) as `0x${string}`, ta, tb, chosen, win) : null), [asset.address, poster, posterOk, chosen, win, ta.reward, ta.dataCost, ta.computeCost, ta.ref, tb.reward, tb.dataCost, tb.computeCost, tb.ref]); // eslint-disable-line react-hooks/exhaustive-deps
  const live = ledgerLive();
  const blocker = !live ? `${CONTRACT_NAME} is not deployed yet, so nothing can be committed. The comparison and the dry run work now.` : !posterOk ? "The poster must be an address or empty." : null;

  async function commit() {
    if (!data || blocker) return;
    const r = await tx.run({ to: CONTRACTS.ledger, data });
    if (!r) return;
    for (const l of r.logs) {
      try {
        const d = decodeEventLog({ abi: LEDGER_ABI as Abi, data: l.data as `0x${string}`, topics: l.topics as [`0x${string}`] }) as unknown as { eventName: string; args: { id: bigint } };
        if (d.eventName === "QuoteCommitted") setNewId(d.args.id.toString());
      } catch {
        // other logs
      }
    }
  }

  return (
    <section className="card pad grid gap-6 grid-cols-1" data-testid="commit-panel" data-reveal="">
      <div>
        <p className="kicker">
          [ Step 2 · <span className="acc">commit</span> ]
        </p>
        <h2 className="display h-card mt-3">Commit the pair before the agent starts</h2>
        <p className="small mt-2 max-w-[720px]">
          One transaction records both quotes, the task you chose and the time, on {CHAIN.name}. Nobody can edit or delete it later, you included. Real costs are then recorded against it on the quote&apos;s page, and settling compares them with this quote.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-3 grid-cols-1">
        <div className="field">
          <span>Task the agent takes</span>
          <div className="seg w-fit" role="group" aria-label="Chosen task">
            {([0, 1] as const).map((i) => (
              <button key={i} type="button" aria-pressed={chosen === i} onClick={() => setChosen(i)} data-testid={`choose-${i ? "b" : "a"}`}>
                Task {i ? "B" : "A"}
              </button>
            ))}
          </div>
          {better !== 2 && chosen !== better ? <span className="tiny warn">You picked the task that keeps less on these numbers. That is recorded as is.</span> : null}
        </div>
        <label className="field">
          <span>Reward payer (optional address)</span>
          <input className={`inp ${posterOk ? "" : "bad"}`} placeholder="0x… or empty: anyone but you" value={poster} onChange={(e) => setPoster(e.target.value)} data-testid="poster" />
        </label>
        <label className="field">
          <span>Anyone may settle after</span>
          <select className="inp" value={win} onChange={(e) => setWin(Number(e.target.value))}>
            {WINDOWS.map((w) => (
              <option key={w.sec} value={w.sec}>
                {w.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn" onClick={() => setDry((v) => !v)} data-testid="dry-commit">
          {dry ? "Hide dry run" : "Dry run (no wallet)"}
        </button>
        {!wallet.address ? (
          <button type="button" className="btn solid" onClick={open} disabled={!live}>
            Connect wallet to commit
          </button>
        ) : (
          <button type="button" className="btn acc" onClick={commit} disabled={Boolean(blocker) || tx.state.s === "wallet" || tx.state.s === "pending"} data-testid="commit-go">
            Commit on {CHAIN.name}
          </button>
        )}
      </div>
      {blocker ? (
        <p className="note warn" data-testid="commit-blocker">
          {blocker}
        </p>
      ) : null}
      {dry && data ? (
        <div className="grid gap-3 grid-cols-1" data-testid="dry-out">
          <p className="small">
            This is exactly what the wallet would be asked to send. Amounts are integers in {asset.symbol}&apos;s smallest unit ({asset.decimals} decimals); references are keccak-256 hashes of the text you typed.
          </p>
          <pre className="pre">
            {`to        ${live ? CONTRACTS.ledger : `${CONTRACT_NAME} (not deployed yet)`}
function  commitPair(asset, poster, a, b, chosen, settleWindow)
asset     ${asset.address}  (${asset.symbol})
poster    ${poster.trim() || ZERO}
a         { reward: ${ta.reward}, dataCost: ${ta.dataCost}, computeCost: ${ta.computeCost}, ref: ${ta.ref} }
b         { reward: ${tb.reward}, dataCost: ${tb.dataCost}, computeCost: ${tb.computeCost}, ref: ${tb.ref} }
chosen    ${chosen} (task ${chosen ? "B" : "A"})
window    ${win} s
value     0
calldata  ${data}`}
          </pre>
        </div>
      ) : null}
      <TxStatus
        state={tx.state}
        done={
          newId ? (
            <Link className="link-u" href={`/quotes/${newId}`} data-testid="new-quote-link">
              Open quote #{newId} and record its costs
            </Link>
          ) : null
        }
      />
    </section>
  );
}

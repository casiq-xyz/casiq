"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { decodeFunctionResult, getAddress, isAddress, recoverTypedDataAddress } from "viem";
import { CHAIN, explorerAddress, explorerTx, shortAddress } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAME, ledgerLive } from "@/config/contracts";
import { assetOf, NATIVE } from "@/config/dex";
import { ERC20_ABI } from "@/lib/abi";
import { rpcCall } from "@/lib/client";
import { allowanceData, approveData, declareRewardData, payCostData, payRewardData, recordCostData, setReporterData, settleData } from "@/lib/quote/calls";
import { LINE_KIND, LINE_KIND_SHORT, type LedgerEvent } from "@/lib/quote/events";
import { COMPONENT, CUT, settleResult } from "@/lib/quote/math";
import { COST_LINE_TYPES, domainOf, lineDigest, randomSalt, textHash, typedDataJson, type CostLine } from "@/lib/quote/typed";
import { formatAmount, parseAmount } from "@/lib/quote/units";
import { useJson } from "@/lib/useJson";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";
import { StackBar, Legend } from "@/components/app/Bars";
import { TxStatus } from "@/components/app/TxStatus";
import { useTx } from "@/components/app/useTx";

type Task = { reward: string; dataCost: string; computeCost: string; ref: string };
type QuoteData = {
  manager: string;
  committedAt: number;
  settleBy: number;
  chosen: number;
  status: number;
  asset: string;
  settledAt: number;
  lines: number;
  poster: string;
  a: Task;
  b: Task;
  rewardGot: string;
  actualData: string;
  actualCompute: string;
  actualOther: string;
  actualNet: string;
  cut: number;
  largest: number;
};
type Answer = { deployed: boolean; found?: boolean; quote?: QuoteData; report?: [string, string, number, string, number]; events?: LedgerEvent[]; readAt?: number };

const B = (s: string) => BigInt(s);
const time = (t: number) => new Date(t * 1000).toISOString().replace("T", " ").slice(0, 16) + " UTC";

export function QuoteReport({ id }: { id: string }) {
  const { data, error, reload } = useJson<Answer>(`/api/quotes?id=${id}`, 20_000);
  const refresh = () => {
    reload();
    // The event list is cached for 15 s on the server; read once more after it has refreshed.
    setTimeout(reload, 16_000);
  };
  if (!ledgerLive())
    return (
      <p className="note warn" data-testid="report-undeployed">
        {CONTRACT_NAME} is not deployed yet, so quote #{id} does not exist on chain. <Link className="link-u" href="/compare">Compare two tasks</Link> now; quotes appear here once the ledger is live.
      </p>
    );
  if (error && !data) return <p className="note bad">{error}</p>;
  if (!data) return <p className="note">Reading quote #{id} from the contract…</p>;
  if (!data.found || !data.quote || !data.report) return <p className="note warn" data-testid="report-missing">There is no quote #{id} on the ledger.</p>;
  return <Report id={id} q={data.quote} rep={data.report} events={data.events ?? []} readAt={data.readAt ?? 0} refresh={refresh} />;
}

function Report({ id, q, rep, events, readAt, refresh }: { id: string; q: QuoteData; rep: [string, string, number, string, number]; events: LedgerEvent[]; readAt: number; refresh?: () => void }) {
  const a = assetOf(q.asset);
  const dec = a?.decimals ?? 18;
  const sym = a?.symbol ?? "units";
  const f = (v: bigint) => `${formatAmount(v, dec, dec === 18 ? 6 : 4)} ${sym}`;
  const chosen = q.chosen ? q.b : q.a;
  const t = { reward: B(chosen.reward), dataCost: B(chosen.dataCost), computeCost: B(chosen.computeCost) };
  const x = { rewardGot: B(q.rewardGot), data: B(q.actualData), compute: B(q.actualCompute), other: B(q.actualOther) };
  const local = settleResult(t, x);
  const settled = q.status === 2;
  const chainAgrees = B(rep[0]) === local.estimated && B(rep[1]) === local.actual && rep[2] === local.cut;
  const scale = [t.reward, x.rewardGot, t.dataCost + t.computeCost, x.data + x.compute + x.other].reduce((m, v) => (v > m ? v : m), 0n);
  const lines = events.filter((e) => e.kind === "cost" || e.kind === "reward");
  const commit = events.find((e) => e.kind === "committed");
  const settleEv = events.find((e) => e.kind === "settled");
  const reporters = events.filter((e) => e.kind === "reporter").reduce<string[]>((acc, e) => (e.kind === "reporter" ? (e.allowed ? [...new Set([...acc, e.reporter.toLowerCase()])] : acc.filter((r) => r !== e.reporter.toLowerCase())) : acc), []);
  const rows: [string, bigint, bigint, boolean][] = [
    ["Reward", t.reward, x.rewardGot, true],
    ["Data", t.dataCost, x.data, false],
    ["Compute", t.computeCost, x.compute, false],
    ["Other (not in the quote)", 0n, x.other, false],
  ];

  return (
    <div className="grid gap-8 grid-cols-1">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`chip up ${settled ? "acc" : ""}`} data-testid="report-status">
          {settled ? `Settled ${time(q.settledAt)}` : "Open"}
        </span>
        <span className="chip mono">manager {shortAddress(q.manager)}</span>
        <span className="chip mono">{sym}</span>
        <span className="chip mono">committed {time(q.committedAt)}</span>
        {!settled ? <span className="chip mono">anyone may settle after {time(q.settleBy)}</span> : null}
        {commit ? (
          <a className="chip mono" href={explorerTx(commit.tx)} target="_blank" rel="noreferrer">
            commit tx ↗
          </a>
        ) : null}
      </div>

      <div className="tasks">
        {([0, 1] as const).map((i) => {
          const tk = i ? q.b : q.a;
          const n = B(tk.reward) - B(tk.dataCost) - B(tk.computeCost);
          return (
            <div key={i} className={`card pad task ${q.chosen === i ? "best" : ""}`}>
              <div className="flex items-center justify-between">
                <span className="display h-card">Task {i ? "B" : "A"}</span>
                {q.chosen === i ? <span className="chip acc up">Chosen</span> : <span className="chip up">Not taken</span>}
              </div>
              <dl className="kv mt-5">
                <dt>Reward quoted</dt>
                <dd className="mono">{f(B(tk.reward))}</dd>
                <dt>Data price</dt>
                <dd className="mono">{f(B(tk.dataCost))}</dd>
                <dt>Compute estimate</dt>
                <dd className="mono">{f(B(tk.computeCost))}</dd>
                <dt>Quoted net</dt>
                <dd className={`mono ${n < 0n ? "bad" : ""}`}>{f(n)}</dd>
                <dt>Reference hash</dt>
                <dd className="mono tiny break">{tk.ref}</dd>
              </dl>
            </div>
          );
        })}
      </div>

      <section className="card pad grid gap-6 grid-cols-1" data-testid="estimate-vs-actual">
        <div className="verdict">
          <div>
            <p className="kicker">Estimate vs actual · task {q.chosen ? "B" : "A"}</p>
            <p className="display h-card mt-3">
              Quoted {f(local.estimated)} · {settled ? "settled" : "so far"} {f(local.actual)}
            </p>
            <p className={`small mt-1 ${local.delta < 0n ? "bad" : "good"}`} data-testid="report-delta">
              {local.delta === 0n ? "Exactly as quoted." : `${local.delta < 0n ? "Below" : "Above"} the quote by ${f(local.delta < 0n ? -local.delta : local.delta)}.`}
            </p>
          </div>
          <span className={`chip up ${chainAgrees ? "acc" : "warn"}`} title="report() read from the contract vs the same arithmetic in the browser">
            {chainAgrees ? "report() matches" : "report() differs"}
          </span>
        </div>
        <div className="tbl-wrap">
          <table className="tbl stack t-eva">
            <thead>
              <tr>
                <th>Line</th>
                <th className="r">Quoted</th>
                <th className="r">Actual</th>
                <th className="r">Effect on margin</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, est, act, isReward]) => {
                const eff = isReward ? act - est : est - act;
                return (
                  <tr key={label}>
                    <td>{label}</td>
                    <td className="r mono">{f(est)}</td>
                    <td className="r mono">{f(act)}</td>
                    <td className={`r mono ${eff < 0n ? "bad" : eff > 0n ? "good" : ""}`}>{eff === 0n ? "0" : `${eff > 0n ? "+" : "−"}${formatAmount(eff < 0n ? -eff : eff, dec, dec === 18 ? 6 : 4)}`}</td>
                  </tr>
                );
              })}
              <tr>
                <td>
                  <b>Net</b>
                </td>
                <td className="r mono">{f(local.estimated)}</td>
                <td className="r mono">{f(local.actual)}</td>
                <td className={`r mono ${local.delta < 0n ? "bad" : local.delta > 0n ? "good" : ""}`}>{local.delta === 0n ? "0" : `${local.delta > 0n ? "+" : "−"}${formatAmount(local.delta < 0n ? -local.delta : local.delta, dec, dec === 18 ? 6 : 4)}`}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="stackbar">
          <StackBar label="Quote" reward={t.reward} data={t.dataCost} compute={t.computeCost} scale={scale} decimals={dec} />
          <StackBar label="Real" reward={x.rewardGot} data={x.data} compute={x.compute} other={x.other} scale={scale} decimals={dec} />
        </div>
        <Legend other />
        <div className="note" data-testid="report-cut">
          <b className="text-white">What cut the margin most: </b>
          {CUT[local.cut]}
          {local.cut ? ` (${f(local.cutAmount)})` : ""}. Largest single cost: {local.largest ? COMPONENT[local.largest] : "none yet"}.{" "}
          {settled ? (settleEv ? <a className="link-u" href={explorerTx(settleEv.tx)} target="_blank" rel="noreferrer">Recorded by settle() ↗</a> : "Recorded by settle().") : "This is what settle() would record right now."}
        </div>
      </section>

      <section className="grid gap-4 grid-cols-1">
        <p className="kicker">Lines on chain ({lines.length})</p>
        {lines.length === 0 ? (
          <p className="note">No cost or reward recorded yet.</p>
        ) : (
          <div className="card tbl-wrap">
            <table className="tbl stack t-lines" data-testid="lines-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Kind</th>
                  <th>What</th>
                  <th className="r">Amount</th>
                  <th>Counterparty</th>
                  <th>Tx</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l) =>
                  l.kind === "cost" ? (
                    <tr key={`${l.tx}-${l.line}`}>
                      <td>{l.line}</td>
                      <td title={LINE_KIND[l.lineKind as keyof typeof LINE_KIND]}>
                        <span className={`chip up ${l.lineKind === 1 || l.lineKind === 3 ? "acc" : ""}`}>{LINE_KIND_SHORT[l.lineKind as keyof typeof LINE_KIND_SHORT]}</span>
                      </td>
                      <td>
                        {COMPONENT[l.component as keyof typeof COMPONENT]} cost
                        {l.provider.toLowerCase() === q.manager.toLowerCase() ? <span className="tiny warn"> · provider is the manager</span> : null}
                        <div className="tiny">signed by {shortAddress(l.signer)}</div>
                      </td>
                      <td className="r mono">{f(B(l.amount))}</td>
                      <td className="mono">
                        <a className="link-u" href={explorerAddress(l.provider)} target="_blank" rel="noreferrer">
                          {shortAddress(l.provider)}
                        </a>
                      </td>
                      <td className="mono">
                        <a className="link-u" href={explorerTx(l.tx)} target="_blank" rel="noreferrer">
                          {l.block.toLocaleString("en-US")}
                        </a>
                      </td>
                    </tr>
                  ) : l.kind === "reward" ? (
                    <tr key={`${l.tx}-${l.line}`}>
                      <td>{l.line}</td>
                      <td title={LINE_KIND[l.lineKind as keyof typeof LINE_KIND]}>
                        <span className={`chip up ${l.lineKind === 1 ? "acc" : "warn"}`}>{LINE_KIND_SHORT[l.lineKind as keyof typeof LINE_KIND_SHORT]}</span>
                      </td>
                      <td>Reward</td>
                      <td className="r mono">{f(B(l.amount))}</td>
                      <td className="mono">{l.lineKind === 1 ? `paid by ${shortAddress(l.payer)}` : "declared by the manager"}</td>
                      <td className="mono">
                        <a className="link-u" href={explorerTx(l.tx)} target="_blank" rel="noreferrer">
                          {l.block.toLocaleString("en-US")}
                        </a>
                      </td>
                    </tr>
                  ) : null,
                )}
              </tbody>
            </table>
          </div>
        )}
        <p className="tiny">
          Paid = the money moved through the ledger to the counterparty in that transaction. Confirmed = the provider signed the same line. Signed = only the manager or a reporter signed it. Declared = the manager states a reward received elsewhere. {readAt ? `Read ${new Date(readAt).toISOString().slice(11, 19)} UTC.` : ""}
        </p>
      </section>

      {!settled ? <Actions id={id} q={q} dec={dec} sym={sym} reporters={reporters} refresh={refresh} /> : <p className="note good">This quote is settled. Its record is final; nobody can add lines or change it.</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ actions */

type ActProps = { id: string; q: QuoteData; dec: number; sym: string; reporters: string[]; refresh?: () => void };

function Actions(p: ActProps) {
  const { address } = useWallet();
  const { open } = useWalletModal();
  const me = address?.toLowerCase() ?? "";
  const isManager = me === p.q.manager.toLowerCase();
  const isReporter = p.reporters.includes(me);
  const [tab, setTab] = useState<"pay" | "sign" | "cosign" | "reward" | "reporter" | "settle">("pay");
  const tabs: [typeof tab, string][] = [
    ["pay", "Pay a cost"],
    ["sign", "Sign a cost line"],
    ["cosign", "Co-sign as provider"],
    ["reward", "Reward"],
    ["reporter", "Reporters"],
    ["settle", "Settle"],
  ];
  return (
    <section className="card pad grid gap-6 grid-cols-1" data-testid="actions">
      <div>
        <p className="kicker">
          [ Step 3 · <span className="acc">record real costs</span> ]
        </p>
        <p className="small mt-2 max-w-[760px]">
          {address ? (isManager ? "You are this quote's manager." : isReporter ? "You are a reporter on this quote: you can pay and sign cost lines." : "You are not the manager or a reporter: you can co-sign a line as its provider, pay the reward (if no other payer was named), submit lines others signed, and settle after the deadline.") : "Every action below has a dry run that needs no wallet. Connect to send."}
        </p>
      </div>
      <div className="tabs" role="group" aria-label="Actions">
        {tabs.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} data-testid={`tab-${k}`}>
            {label}
          </button>
        ))}
      </div>
      {!address ? (
        <button type="button" className="btn solid w-fit" onClick={open}>
          Connect wallet
        </button>
      ) : null}
      {tab === "pay" ? <PayCost {...p} can={isManager || isReporter} /> : null}
      {tab === "sign" ? <SignLine {...p} can={isManager || isReporter} /> : null}
      {tab === "cosign" ? <CoSign {...p} /> : null}
      {tab === "reward" ? <Reward {...p} isManager={isManager} /> : null}
      {tab === "reporter" ? <Reporters {...p} isManager={isManager} /> : null}
      {tab === "settle" ? <Settle {...p} isManager={isManager} /> : null}
    </section>
  );
}

function Dry({ lines }: { lines: string }) {
  const [on, setOn] = useState(false);
  return (
    <div className="grid gap-2 grid-cols-1">
      <button type="button" className="btn sm w-fit" onClick={() => setOn((v) => !v)} data-testid="dry-toggle">
        {on ? "Hide dry run" : "Dry run (no wallet)"}
      </button>
      {on ? (
        <pre className="pre" data-testid="dry-pre">
          {lines}
        </pre>
      ) : null}
    </div>
  );
}

function Amount({ value, set, dec, sym, label = "Amount", testid }: { value: string; set: (v: string) => void; dec: number; sym: string; label?: string; testid?: string }) {
  const bad = value.trim() !== "" && parseAmount(value, dec) === null;
  return (
    <label className="field">
      <span>
        {label} ({sym})
      </span>
      <input className={`inp ${bad ? "bad" : ""}`} inputMode="decimal" value={value} onChange={(e) => set(e.target.value)} data-testid={testid} />
    </label>
  );
}

function Addr({ value, set, label, testid, placeholder = "0x…" }: { value: string; set: (v: string) => void; label: string; testid?: string; placeholder?: string }) {
  const bad = value.trim() !== "" && !isAddress(value.trim());
  return (
    <label className="field">
      <span>{label}</span>
      <input className={`inp ${bad ? "bad" : ""}`} value={value} placeholder={placeholder} onChange={(e) => set(e.target.value)} data-testid={testid} />
    </label>
  );
}

function ComponentPick({ value, set }: { value: number; set: (v: number) => void }) {
  return (
    <div className="field">
      <span>Component</span>
      <div className="seg w-fit" role="group" aria-label="Component">
        {[1, 2, 3].map((c) => (
          <button key={c} type="button" aria-pressed={value === c} onClick={() => set(c)} data-testid={`comp-${c}`}>
            {COMPONENT[c as 1 | 2 | 3]}
          </button>
        ))}
      </div>
    </div>
  );
}

/** ERC-20 quotes: read the allowance and offer an approve of exactly the amount first. */
function useAllowance(asset: string, owner: string | null, amount: bigint | null) {
  const [allow, setAllow] = useState<bigint | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (asset === NATIVE || !owner || amount === null) return;
    let off = false;
    rpcCall<`0x${string}`>("eth_call", [{ to: asset, data: allowanceData(owner as `0x${string}`, CONTRACTS.ledger as `0x${string}`) }, "latest"])
      .then((raw) => {
        if (!off) setAllow(decodeFunctionResult({ abi: ERC20_ABI, functionName: "allowance", data: raw }) as bigint);
      })
      .catch(() => !off && setAllow(null));
    return () => {
      off = true;
    };
  }, [asset, owner, amount, tick]);
  return { allow, recheck: () => setTick((n) => n + 1) };
}

function PayCost({ id, q, dec, sym, refresh, can }: ActProps & { can: boolean }) {
  const { address } = useWallet();
  const tx = useTx();
  const ap = useTx();
  const [comp, setComp] = useState(2);
  const [provider, setProvider] = useState("");
  const [amt, setAmt] = useState("");
  const [ev, setEv] = useState("");
  const amount = parseAmount(amt || "", dec);
  const eth = q.asset === NATIVE;
  const { allow, recheck } = useAllowance(q.asset, address, amount);
  const ok = amount !== null && amount > 0n && isAddress(provider.trim());
  const data = ok ? payCostData(BigInt(id), comp, provider.trim() as `0x${string}`, amount, textHash(ev)) : null;
  const needApprove = !eth && amount !== null && allow !== null && allow < amount;
  const blocker = !address ? null : !can ? "Only the manager or a reporter of this quote can pay a cost line." : provider.trim().toLowerCase() === address.toLowerCase() ? "Paying yourself is not a cost; the contract refuses it." : null;
  return (
    <div className="grid gap-4 grid-cols-1" data-testid="pay-cost">
      <p className="small">The {eth ? "ETH" : sym} goes from your wallet to the provider in the same transaction, and the line is recorded as Paid. Use it for a data purchase or a compute bill you settle on {CHAIN.name}.</p>
      <ComponentPick value={comp} set={setComp} />
      <div className="grid gap-4 md:grid-cols-2 grid-cols-1">
        <Addr value={provider} set={setProvider} label="Provider (who is paid)" testid="pay-provider" />
        <Amount value={amt} set={setAmt} dec={dec} sym={sym} testid="pay-amount" />
      </div>
      <label className="field">
        <span>Evidence (invoice number, receipt link; only its hash is stored)</span>
        <input className="inp" value={ev} onChange={(e) => setEv(e.target.value)} maxLength={300} />
      </label>
      {data ? <Dry lines={`to        ${CONTRACTS.ledger}\nfunction  payCost(id, component, provider, amount, evidence)\nargs      ${id}, ${comp} (${COMPONENT[comp as 1]}), ${provider.trim()}, ${amount}, ${textHash(ev)}\nvalue     ${eth ? `${amount} wei` : "0"}${eth ? "" : `\nbefore    ${sym}.approve(${CONTRACTS.ledger}, ${amount}) if the allowance is lower`}\ncalldata  ${data}`} /> : null}
      {blocker ? <p className="note warn">{blocker}</p> : null}
      {address && data && !blocker ? (
        <div className="flex flex-wrap gap-3">
          {needApprove ? (
            <button type="button" className="btn" onClick={async () => (await ap.run({ to: q.asset, data: approveData(CONTRACTS.ledger as `0x${string}`, amount!) })) && recheck()} data-testid="pay-approve">
              1 · Approve {formatAmount(amount!, dec)} {sym}
            </button>
          ) : null}
          <button type="button" className="btn acc" disabled={needApprove || tx.state.s === "pending" || tx.state.s === "wallet"} onClick={async () => (await tx.run({ to: CONTRACTS.ledger, data, value: eth ? amount! : undefined })) && refresh?.()} data-testid="pay-go">
            {needApprove ? "2 · " : ""}Pay and record
          </button>
        </div>
      ) : null}
      <TxStatus state={ap.state} />
      <TxStatus state={tx.state} />
    </div>
  );
}

type FileLine = CostLine & { signerSig?: `0x${string}`; providerSig?: `0x${string}` };
const lineToJson = (l: FileLine) => JSON.stringify({ ...l, quoteId: l.quoteId.toString(), amount: l.amount.toString(), ledger: CONTRACTS.ledger, chainId: CHAIN.id }, null, 2);
function parseLine(text: string): FileLine | null {
  try {
    const j = JSON.parse(text);
    if (!isAddress(j.provider) || !/^0x[0-9a-fA-F]{64}$/.test(j.evidence) || !/^0x[0-9a-fA-F]{64}$/.test(j.salt)) return null;
    return { quoteId: BigInt(j.quoteId), component: Number(j.component), provider: getAddress(j.provider), amount: BigInt(j.amount), evidence: j.evidence, salt: j.salt, signerSig: j.signerSig, providerSig: j.providerSig };
  } catch {
    return null;
  }
}

function SignLine({ id, q, dec, sym, refresh, can }: ActProps & { can: boolean }) {
  const wallet = useWallet();
  const tx = useTx();
  const [comp, setComp] = useState(2);
  const [provider, setProvider] = useState("");
  const [amt, setAmt] = useState("");
  const [ev, setEv] = useState("");
  const [salt] = useState(() => randomSalt());
  const [signed, setSigned] = useState<FileLine | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const amount = parseAmount(amt || "", dec);
  const line: CostLine | null = amount !== null && amount > 0n && isAddress(provider.trim()) ? { quoteId: BigInt(id), component: comp, provider: getAddress(provider.trim()), amount, evidence: textHash(ev), salt } : null;
  const ledger = CONTRACTS.ledger as `0x${string}`;
  return (
    <div className="grid gap-4 grid-cols-1" data-testid="sign-line">
      <p className="small">
        For a cost paid elsewhere (a cloud bill, a data licence paid by card). You sign the line in your wallet (EIP-712, no gas); anyone can then submit it. Hand the JSON to the provider first if you want their co-signature: the line is then marked Confirmed instead of Signed. {q.asset === NATIVE ? "Amounts in ETH." : `Amounts in ${sym}.`}
      </p>
      <ComponentPick value={comp} set={setComp} />
      <div className="grid gap-4 md:grid-cols-2 grid-cols-1">
        <Addr value={provider} set={setProvider} label="Provider (who charged it)" testid="sign-provider" />
        <Amount value={amt} set={setAmt} dec={dec} sym={sym} testid="sign-amount" />
      </div>
      <label className="field">
        <span>Evidence (invoice number or link; only its hash is signed and stored)</span>
        <input className="inp" value={ev} onChange={(e) => setEv(e.target.value)} maxLength={300} />
      </label>
      {line ? <Dry lines={`EIP-712 domain  CasiqQuoteLedger v1, chain ${CHAIN.id}, ${ledger}\ntype            CostLine(uint256 quoteId,uint8 component,address provider,uint256 amount,bytes32 evidence,bytes32 salt)\nmessage         ${typedDataJson(ledger, line)}\ndigest          ${lineDigest(ledger, line)}`} /> : null}
      {wallet.address && line ? (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="btn"
            disabled={!can}
            title={can ? "" : "Only the manager or a reporter's signature is accepted"}
            onClick={async () => {
              setErr(null);
              try {
                const sig = (await wallet.signTypedData(JSON.parse(typedDataJson(ledger, line)))) as `0x${string}`;
                const who = await recoverTypedDataAddress({ domain: domainOf(ledger), types: COST_LINE_TYPES, primaryType: "CostLine", message: line, signature: sig });
                if (who.toLowerCase() !== wallet.address!.toLowerCase()) throw new Error("The wallet signed with a different account than the one connected.");
                setSigned({ ...line, signerSig: sig });
              } catch (e) {
                setErr(e instanceof Error ? e.message : String(e));
              }
            }}
            data-testid="sign-go"
          >
            Sign the line
          </button>
          {signed ? (
            <button type="button" className="btn acc" disabled={tx.state.s === "pending" || tx.state.s === "wallet"} onClick={async () => (await tx.run({ to: CONTRACTS.ledger, data: recordCostData(signed, signed.signerSig!, signed.providerSig ?? "0x") })) && refresh?.()} data-testid="sign-submit">
              Submit without co-signature
            </button>
          ) : null}
        </div>
      ) : null}
      {!can && wallet.address ? <p className="note warn">This wallet is not the manager or a reporter, so the contract would refuse its signature.</p> : null}
      {err ? <p className="note bad">{err}</p> : null}
      {signed ? (
        <div className="grid gap-2 grid-cols-1">
          <p className="small">Signed line (send this to the provider to co-sign, or keep it):</p>
          <pre className="pre" data-testid="signed-json">
            {lineToJson(signed)}
          </pre>
        </div>
      ) : null}
      <TxStatus state={tx.state} />
    </div>
  );
}

function CoSign({ q, refresh, reporters }: ActProps) {
  const wallet = useWallet();
  const tx = useTx();
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [check, setCheck] = useState<{ text: string; msg: string } | null>(null);
  const ledger = CONTRACTS.ledger as `0x${string}`;
  const line = useMemo(() => (text.trim() ? parseLine(text) : null), [text]);
  const parseErr = text.trim() && !line ? "This is not a cost line JSON from this site or the agent script." : null;
  const signerOk = check && check.text === text ? check.msg : null;
  useEffect(() => {
    if (!line?.signerSig) return;
    let off = false;
    recoverTypedDataAddress({ domain: domainOf(ledger), types: COST_LINE_TYPES, primaryType: "CostLine", message: line, signature: line.signerSig })
      .then((who) => (who.toLowerCase() === q.manager.toLowerCase() ? "signed by the manager" : reporters.includes(who.toLowerCase()) ? "signed by a reporter" : `signed by ${shortAddress(who)}, who is neither the manager nor a reporter`))
      .catch(() => "the signature does not match this line")
      .then((msg) => !off && setCheck({ text, msg }));
    return () => {
      off = true;
    };
  }, [line, text, ledger, q.manager, reporters]);
  const isProvider = Boolean(line && wallet.address && line.provider.toLowerCase() === wallet.address.toLowerCase());
  return (
    <div className="grid gap-4 grid-cols-1" data-testid="cosign">
      <p className="small">Paste a signed cost line. If you are its provider, sign the same line to confirm you charged this amount; then submit it (anyone can) or send the JSON back.</p>
      <textarea className="inp" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder='{"quoteId":"1","component":2,...,"signerSig":"0x…"}' data-testid="cosign-input" />
      {parseErr || err ? <p className="note bad">{parseErr ?? err}</p> : null}
      {line ? (
        <p className="note" data-testid="cosign-summary">
          Quote #{line.quoteId.toString()}, {COMPONENT[line.component as 1] ?? "?"} cost of {line.amount.toString()} (smallest unit) to {shortAddress(line.provider)}. {signerOk ? `Signature: ${signerOk}.` : "No manager or reporter signature yet."}
        </p>
      ) : null}
      {line && wallet.address ? (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="btn"
            disabled={!isProvider}
            title={isProvider ? "" : "Connect the provider's wallet"}
            onClick={async () => {
              try {
                const sig = (await wallet.signTypedData(JSON.parse(typedDataJson(ledger, line)))) as `0x${string}`;
                const next = { ...line, providerSig: sig };
                setText(lineToJson(next));
              } catch (e) {
                setErr(e instanceof Error ? e.message : String(e));
              }
            }}
            data-testid="cosign-go"
          >
            Co-sign as provider
          </button>
          <button type="button" className="btn acc" disabled={!line.signerSig || tx.state.s === "pending"} onClick={async () => (await tx.run({ to: CONTRACTS.ledger, data: recordCostData(line, line.signerSig!, line.providerSig ?? "0x") })) && refresh?.()} data-testid="cosign-submit">
            Submit {line.providerSig ? "confirmed" : "signed"} line
          </button>
        </div>
      ) : null}
      {line && !isProvider && wallet.address ? <p className="tiny">Co-signing needs the provider&apos;s wallet ({shortAddress(line.provider)}). Submitting works from any wallet.</p> : null}
      <TxStatus state={tx.state} />
    </div>
  );
}

function Reward({ id, q, dec, sym, refresh, isManager }: ActProps & { isManager: boolean }) {
  const { address } = useWallet();
  const tx = useTx();
  const ap = useTx();
  const [amt, setAmt] = useState("");
  const [ev, setEv] = useState("");
  const amount = parseAmount(amt || "", dec);
  const eth = q.asset === NATIVE;
  const { allow, recheck } = useAllowance(q.asset, address, amount);
  const named = q.poster !== NATIVE;
  const canPay = Boolean(address) && !isManager && (!named || address!.toLowerCase() === q.poster.toLowerCase());
  const ok = amount !== null && amount > 0n;
  const payData = ok ? payRewardData(BigInt(id), amount, textHash(ev)) : null;
  const decData = ok ? declareRewardData(BigInt(id), amount, textHash(ev)) : null;
  const needApprove = !eth && amount !== null && allow !== null && allow < amount;
  return (
    <div className="grid gap-4 grid-cols-1" data-testid="reward">
      <p className="small">
        {named ? `The reward can be paid through the ledger only by ${shortAddress(q.poster)} (named at commit).` : "Anyone except the manager can pay the reward through the ledger."} It goes straight to the manager ({shortAddress(q.manager)}) and is marked Paid. A reward received elsewhere can only be declared by the manager, and is marked Declared.
      </p>
      <div className="grid gap-4 md:grid-cols-2 grid-cols-1">
        <Amount value={amt} set={setAmt} dec={dec} sym={sym} testid="reward-amount" />
        <label className="field">
          <span>Evidence (job id, payout reference; hashed)</span>
          <input className="inp" value={ev} onChange={(e) => setEv(e.target.value)} maxLength={300} />
        </label>
      </div>
      {payData && decData ? <Dry lines={`pay      payReward(${id}, ${amount}, ${textHash(ev)}) value ${eth ? `${amount} wei` : "0"}\n         ${payData}\ndeclare  declareReward(${id}, ${amount}, ${textHash(ev)})\n         ${decData}`} /> : null}
      {address && ok ? (
        <div className="flex flex-wrap gap-3">
          {canPay && needApprove ? (
            <button type="button" className="btn" onClick={async () => (await ap.run({ to: q.asset, data: approveData(CONTRACTS.ledger as `0x${string}`, amount!) })) && recheck()}>
              1 · Approve {sym}
            </button>
          ) : null}
          <button type="button" className="btn acc" disabled={!canPay || needApprove} onClick={async () => (await tx.run({ to: CONTRACTS.ledger, data: payData!, value: eth ? amount! : undefined })) && refresh?.()} data-testid="reward-pay">
            Pay reward to the manager
          </button>
          <button type="button" className="btn" disabled={!isManager} onClick={async () => (await tx.run({ to: CONTRACTS.ledger, data: decData! })) && refresh?.()} data-testid="reward-declare">
            Declare reward received
          </button>
        </div>
      ) : null}
      <TxStatus state={ap.state} />
      <TxStatus state={tx.state} />
    </div>
  );
}

function Reporters({ id, reporters, refresh, isManager }: ActProps & { isManager: boolean }) {
  const tx = useTx();
  const [who, setWho] = useState("");
  const ok = isAddress(who.trim());
  return (
    <div className="grid gap-4 grid-cols-1" data-testid="reporters">
      <p className="small">A reporter (for example the agent&apos;s own key) can pay and sign cost lines for this quote, nothing else. Adding or removing one takes effect in the same block. Current: {reporters.length ? reporters.map((r) => shortAddress(r)).join(", ") : "none"}.</p>
      <Addr value={who} set={setWho} label="Reporter address" testid="reporter-addr" />
      {ok ? <Dry lines={`add     setReporter(${id}, ${who.trim()}, true)   ${setReporterData(BigInt(id), who.trim() as `0x${string}`, true)}\nremove  setReporter(${id}, ${who.trim()}, false)  ${setReporterData(BigInt(id), who.trim() as `0x${string}`, false)}`} /> : null}
      {ok ? (
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn acc" disabled={!isManager} onClick={async () => (await tx.run({ to: CONTRACTS.ledger, data: setReporterData(BigInt(id), who.trim() as `0x${string}`, true) })) && refresh?.()} data-testid="reporter-add">
            Add reporter
          </button>
          <button type="button" className="btn" disabled={!isManager} onClick={async () => (await tx.run({ to: CONTRACTS.ledger, data: setReporterData(BigInt(id), who.trim() as `0x${string}`, false) })) && refresh?.()}>
            Remove reporter
          </button>
        </div>
      ) : null}
      {!isManager ? <p className="tiny">Only the manager can change reporters.</p> : null}
      <TxStatus state={tx.state} />
    </div>
  );
}

function Settle({ id, q, refresh, isManager }: ActProps & { isManager: boolean }) {
  const { address } = useWallet();
  const tx = useTx();
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now() / 1000);
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 15_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  const late = now > 0 && now >= q.settleBy;
  const can = Boolean(address) && (isManager || late);
  return (
    <div className="grid gap-4 grid-cols-1" data-testid="settle">
      <p className="small">
        Settling closes the quote for good: the contract computes estimated net against actual net and what cut the margin most, and stores it. It moves no money. The manager can settle any time; anyone can after {time(q.settleBy)} ({late ? "passed" : "not yet"}).
      </p>
      <Dry lines={`settle(${id})\ncalldata  ${settleData(BigInt(id))}`} />
      {address ? (
        <button type="button" className="btn acc w-fit" disabled={!can} onClick={async () => (await tx.run({ to: CONTRACTS.ledger, data: settleData(BigInt(id)) })) && refresh?.()} data-testid="settle-go">
          Settle quote #{id}
        </button>
      ) : null}
      <TxStatus state={tx.state} />
    </div>
  );
}

import { formatAmount } from "@/lib/quote/units";

/* One stacked bar per task: data, compute, (other), and what is left, all on one scale so the two tasks compare by length. */
export function StackBar({ label, reward, data, compute, other = 0n, scale, decimals, testid }: { label: string; reward: bigint; data: bigint; compute: bigint; other?: bigint; scale: bigint; decimals: number; testid?: string }) {
  const s = scale > 0n ? scale : 1n;
  const w = (v: bigint) => `${Math.max(0, Math.min(100, Number((v * 10000n) / s) / 100))}%`;
  const left = reward - data - compute - other;
  const title = `${label}: reward ${formatAmount(reward, decimals)}, data ${formatAmount(data, decimals)}, compute ${formatAmount(compute, decimals)}${other ? `, other ${formatAmount(other, decimals)}` : ""}, left ${formatAmount(left, decimals)}`;
  return (
    <div className="row" data-testid={testid}>
      <span className="lab">{label}</span>
      <div className="track" title={title} role="img" aria-label={title}>
        <span className="seg-d" style={{ width: w(data) }} />
        <span className="seg-c" style={{ width: w(compute) }} />
        {other ? <span className="seg-o" style={{ width: w(other) }} /> : null}
        {left > 0n ? <span className="seg-n" style={{ width: w(left) }} /> : <span className="seg-n neg" style={{ width: w(-left) }} />}
      </div>
    </div>
  );
}

export function Legend({ other = false }: { other?: boolean }) {
  return (
    <div className="legend">
      <span>
        <i style={{ background: "#3f3f46" }} />
        Data
      </span>
      <span>
        <i style={{ background: "#71717a" }} />
        Compute
      </span>
      {other ? (
        <span>
          <i style={{ background: "repeating-linear-gradient(135deg,#52525b 0 3px,#3f3f46 3px 6px)" }} />
          Other
        </span>
      ) : null}
      <span>
        <i style={{ background: "var(--acc)" }} />
        Left after costs
      </span>
      <span>
        <i style={{ background: "var(--bad)" }} />
        Loss
      </span>
    </div>
  );
}

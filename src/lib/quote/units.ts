/* Amounts as integers in the asset's smallest unit (USDG: 6 decimals, ETH: 18). Parsing never goes through floats. */

const MAX_U128 = (1n << 128n) - 1n;

/** "12.5" with 6 decimals -> 12500000n. Returns null for anything that is not a plain non-negative decimal or too precise. */
export function parseAmount(text: string, decimals: number): bigint | null {
  const t = text.trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const [whole, frac = ""] = t.split(".");
  if (frac.length > decimals) return null;
  const v = BigInt(whole) * 10n ** BigInt(decimals) + BigInt((frac + "0".repeat(decimals)).slice(0, decimals) || "0");
  return v > MAX_U128 ? null : v;
}

/** 12500000n with 6 decimals -> "12.5". Signed values keep their minus sign. `maxFrac` cuts (never rounds up) extra digits. */
export function formatAmount(v: bigint, decimals: number, maxFrac = decimals): string {
  const neg = v < 0n;
  const a = neg ? -v : v;
  const base = 10n ** BigInt(decimals);
  const whole = (a / base).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  let frac = (a % base).toString().padStart(decimals, "0").slice(0, maxFrac).replace(/0+$/, "");
  if (!frac && a !== 0n && a < base && maxFrac < decimals) {
    // Too small to show at this precision: show the significant digits instead of "0".
    frac = (a % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  }
  return `${neg ? "−" : ""}${whole}${frac ? `.${frac}` : ""}`;
}

/** A bigint share of a total as a percentage with one decimal ("—" when the total is 0). */
export function pct(part: bigint, total: bigint): string {
  if (total === 0n) return "—";
  const x = Number((part * 10000n) / total) / 100;
  return `${x.toFixed(1)}%`;
}

// Helpers for examples/casiq-cost-line.mjs (pure, unit tested in cost-line-lib.test.mjs).
import { keccak256, toHex, hashTypedData, isAddress, getAddress } from "viem";

export const TYPES = {
  CostLine: [
    { name: "quoteId", type: "uint256" },
    { name: "component", type: "uint8" },
    { name: "provider", type: "address" },
    { name: "amount", type: "uint256" },
    { name: "evidence", type: "bytes32" },
    { name: "salt", type: "bytes32" },
  ],
};
export const COMPONENTS = { data: 1, compute: 2, other: 3 };

export const domain = (ledger, chainId) => ({ name: "CasiqQuoteLedger", version: "1", chainId, verifyingContract: getAddress(ledger) });

/** "12.5" with 6 decimals -> 12500000n, exact; throws on anything else. */
export function parseUnitsExact(text, decimals) {
  const t = String(text).trim();
  if (!/^\d+(\.\d+)?$/.test(t)) throw new Error(`not an amount: ${text}`);
  const [w, f = ""] = t.split(".");
  if (f.length > decimals) throw new Error(`more than ${decimals} decimals: ${text}`);
  return BigInt(w) * 10n ** BigInt(decimals) + BigInt((f + "0".repeat(decimals)).slice(0, decimals) || "0");
}

export const textHash = (t) => (t && String(t).trim() ? keccak256(toHex(String(t).trim())) : `0x${"0".repeat(64)}`);

/** Builds a cost line from CLI options. `salt` defaults to the hash of the evidence text plus the time, so lines differ. */
export function buildLine({ quote, component, provider, amount, decimals, evidence, salt }) {
  if (!/^\d+$/.test(String(quote))) throw new Error("--quote must be a quote id");
  const c = COMPONENTS[String(component).toLowerCase()];
  if (!c) throw new Error("--component must be data, compute or other");
  if (!isAddress(provider)) throw new Error("--provider must be an address");
  const line = {
    quoteId: BigInt(quote),
    component: c,
    provider: getAddress(provider),
    amount: parseUnitsExact(amount, Number(decimals)),
    evidence: textHash(evidence),
    salt: salt ?? keccak256(toHex(`${evidence ?? ""}|${Date.now()}|${Math.random()}`)),
  };
  if (line.amount === 0n) throw new Error("--amount must be above 0");
  return line;
}

export const digestOf = (ledger, chainId, line) => hashTypedData({ domain: domain(ledger, chainId), types: TYPES, primaryType: "CostLine", message: line });

/** JSON file format shared between the reporter, the provider and whoever submits. */
export const toFile = (line, extra = {}) => JSON.stringify({ ...line, quoteId: line.quoteId.toString(), amount: line.amount.toString(), ...extra }, null, 2);
export const fromFile = (text) => {
  const j = JSON.parse(text);
  return { line: { quoteId: BigInt(j.quoteId), component: Number(j.component), provider: getAddress(j.provider), amount: BigInt(j.amount), evidence: j.evidence, salt: j.salt }, signerSig: j.signerSig ?? null, providerSig: j.providerSig ?? null };
};

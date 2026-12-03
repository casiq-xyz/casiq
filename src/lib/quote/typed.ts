import { encodeAbiParameters, hashTypedData, keccak256, toHex } from "viem";
import { CHAIN } from "@/config/brand";

/* EIP-712 cost lines: the manager or a reporter signs one, the provider may co-sign the same digest, anyone submits it. */

export type CostLine = { quoteId: bigint; component: number; provider: `0x${string}`; amount: bigint; evidence: `0x${string}`; salt: `0x${string}` };

export const COST_LINE_TYPES = {
  CostLine: [
    { name: "quoteId", type: "uint256" },
    { name: "component", type: "uint8" },
    { name: "provider", type: "address" },
    { name: "amount", type: "uint256" },
    { name: "evidence", type: "bytes32" },
    { name: "salt", type: "bytes32" },
  ],
} as const;

export const domainOf = (ledger: `0x${string}`, chainId: number = CHAIN.id) => ({ name: "CasiqQuoteLedger", version: "1", chainId, verifyingContract: ledger }) as const;

/** The digest the contract's lineDigest() returns for this line. */
export function lineDigest(ledger: `0x${string}`, line: CostLine, chainId: number = CHAIN.id) {
  return hashTypedData({ domain: domainOf(ledger, chainId), types: COST_LINE_TYPES, primaryType: "CostLine", message: line });
}

/** eth_signTypedData_v4 payload (JSON string) for a wallet. */
export function typedDataJson(ledger: `0x${string}`, line: CostLine, chainId: number = CHAIN.id) {
  return JSON.stringify(
    {
      types: {
        EIP712Domain: [
          { name: "name", type: "string" },
          { name: "version", type: "string" },
          { name: "chainId", type: "uint256" },
          { name: "verifyingContract", type: "address" },
        ],
        ...COST_LINE_TYPES,
      },
      domain: domainOf(ledger, chainId),
      primaryType: "CostLine",
      message: { ...line, quoteId: line.quoteId.toString(), amount: line.amount.toString() },
    },
    null,
    0,
  );
}

/** Hash of free text (invoice number, URL, job id) as the bytes32 the contract stores. Empty text -> zero. */
export function textHash(text: string): `0x${string}` {
  const t = text.trim();
  return t ? keccak256(toHex(t)) : `0x${"0".repeat(64)}`;
}

/** A random 32-byte salt from the browser's crypto. */
export function randomSalt(): `0x${string}` {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return toHex(b);
}

/** Same quote hash the contract emits in QuoteCommitted (for checking a commit against what was shown). */
export function quoteHash(p: {
  chainId: number;
  ledger: `0x${string}`;
  id: bigint;
  manager: `0x${string}`;
  asset: `0x${string}`;
  poster: `0x${string}`;
  a: { reward: bigint; dataCost: bigint; computeCost: bigint; ref: `0x${string}` };
  b: { reward: bigint; dataCost: bigint; computeCost: bigint; ref: `0x${string}` };
  chosen: number;
}) {
  const task = { type: "tuple", components: [{ name: "reward", type: "uint128" }, { name: "dataCost", type: "uint128" }, { name: "computeCost", type: "uint128" }, { name: "ref", type: "bytes32" }] } as const;
  return keccak256(
    encodeAbiParameters(
      [{ type: "uint256" }, { type: "address" }, { type: "uint256" }, { type: "address" }, { type: "address" }, { type: "address" }, task, task, { type: "uint8" }],
      [BigInt(p.chainId), p.ledger, p.id, p.manager, p.asset, p.poster, p.a, p.b, p.chosen],
    ),
  );
}

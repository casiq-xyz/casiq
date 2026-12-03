/*
 * Robinhood Chain (4663) contracts Casiq reads. Each was read on chain through the official RPC on 3 Dec 2026 (fork test
 * contracts/test/CasiqFork.t.sol checks them again): code present, decimals and answers as noted. None is a Casiq contract.
 */

export const NATIVE = "0x0000000000000000000000000000000000000000";
/** Global Dollar (USDG), 6 decimals. Many lookalikes use the same symbol; only this address is offered. */
export const USDG = "0x5fc5360d0400a0fd4f2af552add042d716f1d168";
/** Chainlink ETH / USD standard proxy on Robinhood Chain, 8 decimals (description() "ETH / USD"). */
export const ETH_USD_FEED = "0x78f3556b67e17df817d51ef5a990cdaf09e8d3a9";

/** Assets a quote can be denominated and paid in. */
export const ASSETS = [
  { id: "usdg", address: USDG, symbol: "USDG", decimals: 6, label: "USDG (Global Dollar)" },
  { id: "eth", address: NATIVE, symbol: "ETH", decimals: 18, label: "ETH (native)" },
] as const;
export type AssetDef = (typeof ASSETS)[number];

export function assetOf(address: string): AssetDef | null {
  const a = address.toLowerCase();
  return ASSETS.find((x) => x.address === a) ?? null;
}

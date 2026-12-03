import { isAddress } from "@/config/brand";

/*
 * Casiq's own contract on Robinhood Chain (chain 4663).
 *   ledger  CasiqQuoteLedger (+ internal library CasiqMarginMath, inlined): quote pairs committed before an agent takes work,
 *           cost lines (paid through the contract, or signed with EIP-712 by the manager or a reporter and optionally
 *           co-signed by the provider), rewards (paid through the contract or declared), and settlement computed on chain.
 *           Payments are forwarded in the same call; it holds nothing. No owner, no admin, no fee, no upgrade.
 * Live since 3 Dec 2026 (block 128973791); source verified on Sourcify (creation and runtime match).
 */
const DEPLOYED = {
  ledger: "0xb802cd9a3c8d11450e31d97098155f74e0d58cc8" as string,
  /** Block of the deployment transaction (log scans start here). */
  block: 128973791,
  /** Creation transaction. */
  tx: "0xee6f98df3e71ddc54121d59e16ed2432ec98292360430a8397ee428f7657357c" as string,
};

/**
 * Local tests only: NEXT_PUBLIC_CASIQ_TEST_CONTRACTS='{"ledger":"0x…","block":1}' at build time points a second build at a
 * contract on an anvil chain. Never set it on Vercel.
 */
function testOverride(): typeof DEPLOYED | null {
  const raw = process.env.NEXT_PUBLIC_CASIQ_TEST_CONTRACTS;
  if (!raw) return null;
  try {
    const v = { ...DEPLOYED, ...(JSON.parse(raw) as Partial<typeof DEPLOYED>) };
    return isAddress(v.ledger) ? v : null;
  } catch {
    return null;
  }
}

export const CONTRACTS = testOverride() ?? DEPLOYED;
export const ledgerLive = () => isAddress(CONTRACTS.ledger);
export const CONTRACT_NAME = "CasiqQuoteLedger" as const;
/** The deployed source is verified on Sourcify (creation + runtime match); a test build points elsewhere, so it says nothing there. */
export const sourceVerified = () => ledgerLive() && CONTRACTS.ledger.toLowerCase() === DEPLOYED.ledger.toLowerCase();

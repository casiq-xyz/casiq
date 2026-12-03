import { isAddress } from "@/config/brand";

/*
 * Casiq's own contract on Robinhood Chain (chain 4663).
 *   ledger  CasiqQuoteLedger (+ internal library CasiqMarginMath, inlined): quote pairs committed before an agent takes work,
 *           cost lines (paid through the contract, or signed with EIP-712 by the manager or a reporter and optionally
 *           co-signed by the provider), rewards (paid through the contract or declared), and settlement computed on chain.
 *           Payments are forwarded in the same call; it holds nothing. No owner, no admin, no fee, no upgrade.
 * Not deployed yet: the owner deploys it from /deploy (localhost only). Until then every write is disabled with that reason;
 * the comparison and every dry run work without it.
 */
const DEPLOYED = {
  ledger: "" as string,
  /** Block of the deployment transaction (log scans start here). */
  block: 0,
  /** Creation transaction. */
  tx: "" as string,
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

import { BRAND, CHAIN, TOKEN, hasGithub } from "@/config/brand";
import { CONTRACTS, ledgerLive, sourceVerified } from "@/config/contracts";

export const dynamic = "force-static";

export function GET() {
  const lines = [
    `# ${BRAND.name}`,
    "",
    `> ${BRAND.slogan} ${BRAND.tagline} A manager enters two paid tasks (reward, data price, compute estimate) and sees the net of each and the gap. The pair and the chosen task are then committed on ${CHAIN.name} (CasiqQuoteLedger), the real costs of the chosen task are recorded as they happen (paid to the provider through the contract, or signed with EIP-712 by the manager or a reporter and optionally co-signed by the provider), the reward is paid through the contract or declared, and settle() records estimated net against actual net and the component that cut the margin most. The contract holds no funds between transactions and has no admin. No token is needed. Not affiliated with Robinhood.`,
    "",
    `Network: ${CHAIN.name} (chain ${CHAIN.id}), gas ETH. Quote assets: USDG 0x5fc5360d0400a0fd4f2af552add042d716f1d168 or native ETH.`,
    `Compare (works without a wallet): ${BRAND.url}/compare`,
    `Quotes on chain: ${BRAND.url}/quotes (JSON: ${BRAND.url}/api/quotes, one quote: ${BRAND.url}/api/quotes?id=<n>)`,
    `Docs, roles, EIP-712 types, agent script: ${BRAND.url}/docs`,
    `Proof of deployment: ${BRAND.url}/api/proof`,
    `Health: ${BRAND.url}/api/health`,
    `CasiqQuoteLedger: ${ledgerLive() ? `${CONTRACTS.ledger} (${CHAIN.explorer}/address/${CONTRACTS.ledger}), deployed at block ${CONTRACTS.block}${sourceVerified() ? ", source verified" : ""}` : "not deployed yet"}`,
    `Token ${BRAND.symbol}: ${TOKEN.isLive ? BRAND.ca : "TBA (not launched)"}`,
    ...(hasGithub ? [`Source: ${BRAND.github}`] : []),
    ...(BRAND.hasX ? [`X: ${BRAND.x}`] : []),
  ];
  return new Response(lines.join("\n") + "\n", { headers: { "content-type": "text/plain; charset=utf-8" } });
}

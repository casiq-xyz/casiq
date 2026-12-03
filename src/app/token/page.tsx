import type { Metadata } from "next";
import { PageHead } from "@/components/site/PageHead";
import { CaBox } from "@/components/site/CaCopy";
import { TILE_SRC } from "@/components/site/Mark";
import { BRAND, CHAIN, TOKEN, buyUrl, chartUrl } from "@/config/brand";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  path: "/token",
  title: `${BRAND.symbol} | ${BRAND.name}`,
  description: `${BRAND.symbol} is the ${BRAND.name} token on ${CHAIN.name}. Comparing, committing, recording and settling quotes work without it; token features are a Concept.`,
});

export default function TokenPage() {
  const chart = chartUrl(BRAND.ca);
  return (
    <>
      <PageHead kicker="Token" title={`${BRAND.symbol}`} lead={`${BRAND.symbol}, the ${BRAND.name} token. Token name ${BRAND.tokenName}, on ${CHAIN.name} (gas ETH). Launchpad: ${TOKEN.isLive ? "Pons" : "TBA"}.`} />
      <section className="pb-28">
        <div className="wrap grid max-w-[980px] gap-6 grid-cols-1">
          <div className="card pad grid gap-5 grid-cols-1" data-reveal="">
            <div className="flex items-center gap-4">
              <img src={TILE_SRC} alt={`${BRAND.symbol} token logo`} width={56} height={56} className="rounded-2xl" data-testid="token-logo" />
              <div>
                <p className="display h-sm">{BRAND.tokenName}</p>
                <p className="tiny">{BRAND.symbol}</p>
              </div>
            </div>
            <p className="label-up">Contract address</p>
            <CaBox testid="token-ca" />
            <p className="small">
              {TOKEN.isLive ? "This is the only address of the token. Anything else using the name is not it." : "Not published yet. Until it is, any address claiming to be the token is not it."} {BRAND.name} never sends direct messages first.
            </p>
            <div className="flex flex-wrap gap-3">
              <a className="btn solid" href={buyUrl()} target="_blank" rel="noreferrer">
                {TOKEN.isLive ? "Open on the launchpad" : "At launch"}
              </a>
              {chart ? (
                <a className="btn" href={chart} target="_blank" rel="noreferrer">
                  Chart on DEXTools
                </a>
              ) : null}
            </div>
          </div>
          <div className="card pad grid gap-4 grid-cols-1" id="features" data-reveal="">
            <p className="flex items-center gap-3">
              <span className="display h-sm">Token features</span> <span className="chip up warn">Concept</span>
            </p>
            <ul className="small list-disc pl-5">
              <li>Buy runs that compare many cost scenarios at once (several data prices, compute ranges and rewards for one task list), for teams that weigh more than two tasks.</li>
            </ul>
            <p className="small">
              Not built. Comparing two tasks, committing the pair, recording real costs and settling all work today without {BRAND.symbol}, and stay free apart from {CHAIN.name} gas. Nothing here is a promise of price, returns or any payout, and nothing here is advice.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

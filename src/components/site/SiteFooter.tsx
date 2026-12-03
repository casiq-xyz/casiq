import Link from "next/link";
import { BRAND, CHAIN, hasGithub, shortAddress } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAME, ledgerLive } from "@/config/contracts";
import { NAV } from "@/config/nav";
import { CaBox } from "@/components/site/CaCopy";
import { MarkGlyph } from "@/components/site/Mark";
import { ToTop } from "@/components/site/Rail";

export function SiteFooter() {
  const live = ledgerLive();
  return (
    <footer className="ftr">
      <div className="wrap">
        <div className="grid gap-12 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] grid-cols-1">
          <div className="grid content-start gap-4 grid-cols-1">
            <p className="hdr-logo">
              <MarkGlyph size={26} />
              <span>{BRAND.name.toUpperCase()}</span>
            </p>
            <p className="small max-w-[380px]">
              {BRAND.slogan} {BRAND.tagline} Built on {CHAIN.name}.
            </p>
            <CaBox testid="footer-ca" />
          </div>
          <div>
            <h4>Navigate</h4>
            <ul>
              <li>
                <Link href="/">Home</Link>
              </li>
              {NAV.map((n) => (
                <li key={n.href}>
                  <Link href={n.href}>{n.label}</Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4>Proof</h4>
            <ul>
              <li>
                <a href="/api/proof">/api/proof</a>
              </li>
              <li>
                <a href="/api/health">/api/health</a>
              </li>
              <li>
                <a href="/llms.txt">llms.txt</a>
              </li>
              <li>
                {live ? (
                  <a href={`${CHAIN.explorer}/address/${CONTRACTS.ledger}?tab=logs`} target="_blank" rel="noreferrer">
                    {CONTRACT_NAME} {shortAddress(CONTRACTS.ledger)}
                  </a>
                ) : (
                  <span>{CONTRACT_NAME}: not deployed yet</span>
                )}
              </li>
            </ul>
          </div>
          <div>
            <h4>Elsewhere</h4>
            <ul>
              {BRAND.hasX ? (
                <li>
                  <a href={BRAND.x} target="_blank" rel="noreferrer">
                    X {BRAND.xHandle}
                  </a>
                </li>
              ) : (
                <li>X account: not set yet</li>
              )}
              {hasGithub ? (
                <li>
                  <a href={BRAND.github} target="_blank" rel="noreferrer">
                    Source on GitHub
                  </a>
                </li>
              ) : null}
              <li>
                <a href={CHAIN.explorer} target="_blank" rel="noreferrer">
                  {CHAIN.name} explorer
                </a>
              </li>
            </ul>
          </div>
        </div>
        <hr className="rule mt-14" />
        <div className="mt-6 flex flex-wrap justify-between gap-4 tiny">
          <span>© 2026 {BRAND.name}. Not financial advice. The site never holds keys or funds.</span>
          <span>
            {CHAIN.name} · chain {CHAIN.id} · gas {CHAIN.nativeSymbol}
          </span>
        </div>
      </div>
      <ToTop />
    </footer>
  );
}

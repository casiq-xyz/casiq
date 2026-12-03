import type { Metadata } from "next";
import { PageHead } from "@/components/site/PageHead";
import { QuoteList } from "@/components/app/QuoteList";
import { BRAND, CHAIN } from "@/config/brand";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  path: "/quotes",
  title: `Quotes on chain | ${BRAND.name}`,
  description: `Every quote pair committed to CasiqQuoteLedger on ${CHAIN.name}: the chosen task, the quoted nets, the cost lines recorded and the settled result.`,
});

export default function QuotesPage() {
  return (
    <>
      <PageHead kicker="My quotes · all quotes" title="Quotes on chain" lead={<>Every pair committed to the ledger, read from its events. Open one to see estimate against actual, its lines with transaction links, and what cut the margin.</>} />
      <section className="pb-28">
        <div className="wrap">
          <QuoteList />
        </div>
      </section>
    </>
  );
}

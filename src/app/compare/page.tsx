import type { Metadata } from "next";
import { PageHead } from "@/components/site/PageHead";
import { Compare } from "@/components/app/Compare";
import { BRAND, CHAIN } from "@/config/brand";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  path: "/compare",
  title: `Compare two tasks | ${BRAND.name}`,
  description: `Enter the reward, data price and compute estimate of two paid tasks and see what each leaves after costs, then commit the pair and your choice on ${CHAIN.name}.`,
});

export default function ComparePage() {
  return (
    <>
      <PageHead
        kicker="Step 1 · compare"
        title="Two tasks. One question."
        lead={
          <>
            What is left of each reward after data and compute? Enter both quotes; the nets and the gap update as you type, in your browser. No wallet needed until you commit.
          </>
        }
      />
      <section className="pb-28">
        <div className="wrap">
          <Compare />
        </div>
      </section>
    </>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHead } from "@/components/site/PageHead";
import { QuoteReport } from "@/components/app/QuoteReport";
import { BRAND } from "@/config/brand";
import { pageMeta } from "@/lib/seo";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return pageMeta({ path: `/quotes/${id}`, title: `Quote #${id} | ${BRAND.name}`, description: `Quote #${id}: two tasks compared before the agent committed, the real cost lines recorded against the chosen one, and estimated net against actual net.`, noindex: true });
}

export default async function QuotePage({ params }: Props) {
  const { id } = await params;
  if (!/^[1-9]\d{0,11}$/.test(id)) notFound();
  return (
    <>
      <PageHead kicker="Quote report" title={`Quote #${id}`} lead={<>Read from the contract now: both tasks as quoted, the task taken, every real line recorded against it, and the result.</>} />
      <section className="pb-28">
        <div className="wrap">
          <QuoteReport id={id} />
        </div>
      </section>
    </>
  );
}

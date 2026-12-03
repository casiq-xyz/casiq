import Link from "next/link";
import { BRAND, CHAIN, shortAddress } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAME, ledgerLive, sourceVerified } from "@/config/contracts";
import { TILE_SRC } from "@/components/site/Mark";
import { Letters } from "@/components/site/Letters";
import { Marquee } from "@/components/site/Marquee";
import { Scramble } from "@/components/site/Scramble";
import { Rail } from "@/components/site/Rail";
import { StackBar, Legend } from "@/components/app/Bars";
import { Story } from "@/components/home/Story";
import { Process } from "@/components/home/Process";
import { Mixer } from "@/components/home/Mixer";

const RAIL = [
  { id: "top", label: "Home" },
  { id: "sum", label: "The sum" },
  { id: "example", label: "Example" },
  { id: "how", label: "How" },
  { id: "chain", label: "Chain" },
  { id: "lines", label: "Lines" },
  { id: "faq", label: "FAQ" },
];

const KINDS = [
  { k: "PD", t: "Paid", d: "The cost went through the ledger to the provider in the same transaction. The transfer is the proof." },
  { k: "CF", t: "Confirmed", d: "The manager or a reporter signed the invoice line, and the provider signed the same line." },
  { k: "SG", t: "Signed", d: "Only the manager or a reporter signed it. Shown as their statement, never as a payment." },
  { k: "DC", t: "Declared", d: "A reward the manager says arrived outside the ledger. Labelled so nobody mistakes it for a paid one." },
];

const FAQ: [string, string][] = [
  ["Do I need a wallet to compare?", "No. The comparison runs in your browser on the numbers you type. A wallet is needed only to commit the pair and record lines, and each of those has a dry run that shows the exact call first."],
  ["Does the contract hold my money?", `No. ${CONTRACT_NAME} forwards every payment to its receiver in the same transaction and refuses plain ETH. Between transactions its balance is zero, which the tests check after every random sequence of actions.`],
  ["Who can write on a quote?", "The manager who committed it, and reporters the manager adds for that quote. A provider can co-sign a line about itself. The reward payer can be named at commit. Anyone can submit a line someone else signed, and anyone can settle after the deadline."],
  ["Can a signed cost be false?", "Yes, and the site says so. A Signed line is the signer's statement. Paid lines moved real money, Confirmed lines carry the provider's signature too. The report keeps the kinds apart."],
  ["Why not measure the compute?", "A web page cannot see an agent's machines or cloud bill, and timing something in your browser would measure your laptop. Costs are recorded where they are real: payments and invoices."],
  [`Do I need ${BRAND.symbol}?`, `No. Every step works without it; you pay ${CHAIN.name} gas only. Token features are a Concept on the token page.`],
];

export default function Home() {
  const live = ledgerLive();
  const ex = { a: { reward: 100n, data: 50n, compute: 30n }, b: { reward: 70n, data: 12n, compute: 8n } };
  return (
    <>
      <Rail items={RAIL} />

      <section className="hero" id="top">
        <div className="hero-bg" aria-hidden="true" />
        <div className="hero-rings" aria-hidden="true" />
        <div className="wrap relative">
          <div className="hero-mark" aria-hidden="true">
            <span className="ring" />
            <span className="halo" />
            <span className="tile">
              <img src={TILE_SRC} alt="" width={64} height={64} />
            </span>
          </div>
          <h1 className="display h-hero mt-12">
            <Letters text="Net before" />
            <br />
            <Letters text="you commit" className="acc" />
          </h1>
          <p className="lead mx-auto mt-8 max-w-[620px]" data-reveal="">
            {BRAND.slogan} {BRAND.tagline} Put two paid AI tasks side by side, commit the pair and your choice on {CHAIN.name}, record the real costs, and settle estimate against actual.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3" data-reveal="" style={{ "--delay": "200ms" } as React.CSSProperties}>
            <Link href="/compare" className="btn solid" data-testid="hero-compare">
              Compare two tasks <span className="arr">→</span>
            </Link>
            <Link href="/docs" className="btn">
              How it works
            </Link>
          </div>
          <p className="tiny mt-6" data-reveal="" style={{ "--delay": "300ms" } as React.CSSProperties}>
            {live ? (
              <>
                {CONTRACT_NAME} is live on {CHAIN.name}:{" "}
                <a className="link-u mono" href={`${CHAIN.explorer}/address/${CONTRACTS.ledger}`} target="_blank" rel="noreferrer">
                  {shortAddress(CONTRACTS.ledger)}
                </a>
                {sourceVerified() ? ", source verified." : "."}
              </>
            ) : (
              `${CONTRACT_NAME}: not deployed yet. Comparing works now; committing opens once it is live.`
            )}
          </p>
        </div>
        <div className="cue" aria-hidden="true">
          SCROLL
          <i />
        </div>
      </section>

      <Marquee words={["Reward", "Data", "Compute", "Net", "Commit", "Settle"]} />

      <Story />

      <section className="sec" id="example">
        <div className="wrap">
          <div className="sec-head" data-reveal="">
            <p className="kicker">
              [ 02 · <span className="acc">a worked example</span> ]
            </p>
            <h2 className="display h-sec">
              <Letters text="The bigger reward lost" />
            </h2>
          </div>
          <div className="card feat mt-12" data-reveal="">
            <div className="feat-art">
              <div className="stackbar">
                <StackBar label="A" reward={ex.a.reward} data={ex.a.data} compute={ex.a.compute} scale={100n} decimals={0} />
                <StackBar label="B" reward={ex.b.reward} data={ex.b.data} compute={ex.b.compute} scale={100n} decimals={0} />
              </div>
              <Legend />
            </div>
            <div className="pad grid content-center gap-5 grid-cols-1">
              <p className="tiny">An example of the arithmetic, not a past job.</p>
              <dl className="kv">
                <dt>Task A</dt>
                <dd className="mono">100 − 80 data and compute = 20</dd>
                <dt>Task B</dt>
                <dd className="mono">70 − 20 data and compute = 50</dd>
                <dt>Gap</dt>
                <dd className="mono acc">B keeps 30 more</dd>
              </dl>
              <p className="small">The larger reward leaves less. CASIQ shows that before the agent commits, writes the pair down on chain, and checks it against the real bills afterwards.</p>
              <Link href="/compare" className="btn acc w-fit">
                Try it with your numbers <span className="arr">→</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Scramble text="Estimates are cheap. Invoices are not." />

      <section className="sec" id="how">
        <div className="wrap">
          <div className="sec-head" data-reveal="">
            <p className="kicker">
              [ 03 · <span className="acc">how a quote moves</span> ]
            </p>
            <h2 className="display h-sec">
              <Letters text="Four steps, one record" />
            </h2>
          </div>
          <div className="mt-12" data-reveal="">
            <Process />
          </div>
        </div>
      </section>

      <section className="sec" id="chain">
        <div className="wrap">
          <div className="sec-head" data-reveal="">
            <p className="kicker">
              [ 04 · <span className="acc">read from the chain now</span> ]
            </p>
            <h2 className="display h-sec">
              <Letters text={CHAIN.name} />
            </h2>
            <p className="lead">The board below is fed by the site&apos;s own read of {CHAIN.name}: base fees, the latest block, Chainlink ETH/USD and whether the ledger has code.</p>
          </div>
          <div className="mt-12" data-reveal="">
            <Mixer />
          </div>
        </div>
      </section>

      <Marquee words={["Paid", "Confirmed", "Signed", "Declared"]} reverse bright />

      <section className="sec" id="lines">
        <div className="wrap">
          <div className="sec-head" data-reveal="">
            <p className="kicker">
              [ 05 · <span className="acc">every line says what it is</span> ]
            </p>
            <h2 className="display h-sec">
              <Letters text="Four kinds of line" />
            </h2>
          </div>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 grid-cols-1" data-rows="">
            {KINDS.map((k) => (
              <div key={k.k} className="card role pad">
                <p className="mono-big" aria-hidden="true">
                  {k.k}
                </p>
                <div>
                  <h3 className="display h-card">{k.t}</h3>
                  <p className="small mt-2">{k.d}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="sec" id="faq">
        <div className="wrap grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] grid-cols-1">
          <div data-reveal="">
            <p className="kicker">
              [ 06 · <span className="acc">questions</span> ]
            </p>
            <h2 className="display h-sec mt-4">
              <Letters text="Plain answers" />
            </h2>
          </div>
          <div data-rows="">
            {FAQ.map(([q, a]) => (
              <details key={q} className="faq">
                <summary>
                  {q}
                  <span className="chev" aria-hidden="true">
                    ⌄
                  </span>
                </summary>
                <p className="a">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="sec glow text-center">
        <div className="wrap">
          <h2 className="display h-hero">
            <Letters text="Run the numbers" />
          </h2>
          <Link href="/compare" className="btn solid mt-10">
            Compare two tasks <span className="arr">→</span>
          </Link>
        </div>
      </section>
    </>
  );
}

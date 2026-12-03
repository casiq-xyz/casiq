import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/site/PageHead";
import { BRAND, CHAIN } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAME, ledgerLive, sourceVerified } from "@/config/contracts";
import { USDG } from "@/config/dex";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  path: "/docs",
  title: `Docs | ${BRAND.name}`,
  description: `How ${BRAND.name} works: quote pairs, cost lines (paid, signed, confirmed), rewards, settlement, every role's powers, the EIP-712 type and the agent script.`,
});

const ROLES: [string, string, string][] = [
  ["Manager", "The wallet that committed the pair.", "Records and pays costs, declares a reward received elsewhere, adds or removes reporters, settles any time. Cannot edit or delete the quote or any line, cannot pay itself a cost or a reward."],
  ["Reporter", "Added by the manager for one quote (for example the agent's own key).", "Pays and signs cost lines for that quote. Nothing else: no reward, no settle, no reporters."],
  ["Provider", "Whoever is paid or charged for data or compute.", "Receives payments directly. May co-sign a line so it shows as Confirmed. Has no other power over the quote."],
  ["Poster", "Optional, named at commit.", "When named, the only address that can pay the reward through the ledger. When not named, anyone but the manager can."],
  ["Anyone", "Every other address.", "Reads everything, submits lines the manager or a reporter signed (and pays their gas), settles after the settle deadline. Settling moves no money."],
];

const KINDS: [string, string][] = [
  ["Paid", "payCost / payReward: the money went through the ledger to the counterparty in that transaction. The transfer itself is the evidence."],
  ["Confirmed", "recordCost with two signatures: the manager or a reporter, and the provider named in the line, signed the same EIP-712 line."],
  ["Signed", "recordCost with one signature from the manager or a reporter. It is their statement; the provider did not sign it."],
  ["Declared", "declareReward: the manager states a reward received outside the ledger, with an evidence hash. The ledger cannot check it; the report labels it."],
];

export default function DocsPage() {
  const live = ledgerLive();
  return (
    <>
      <PageHead kicker="Docs" title="How a quote moves" lead={<>Compare, commit, record, settle. What each step does, who can do what, and what the ledger cannot know.</>} />
      <section className="pb-28">
        <div className="wrap grid gap-16 grid-cols-1">
          <div className="grid gap-6 md:grid-cols-2 grid-cols-1" data-rows="">
            {[
              ["01", "Compare", `Two tasks, each with a reward, a data price and a compute estimate. Net = reward − data − compute. The page shows both nets and the gap as you type (browser arithmetic${live ? ", checked against the contract's compare() by eth_call" : "; checked against the contract's compare() once it is live"}).`],
              ["02", "Commit", `commitPair(asset, poster, A, B, chosen, settleWindow) stores both quotes, the task chosen and the block time. Asset: USDG (${USDG.slice(0, 6)}…${USDG.slice(-4)}) or native ETH. Task references are hashes of your text. Nothing can be changed afterwards.`],
              ["03", "Record", "Real costs of the chosen task, as they happen: pay the provider through the ledger (Paid), or record an invoice paid elsewhere signed with EIP-712 by the manager or a reporter (Signed), optionally co-signed by the provider (Confirmed). The reward: paid through the ledger to the manager, or declared."],
              ["04", "Settle", "settle() computes, on chain: estimated net of the chosen task, actual net (reward received − all costs), the component that came in worst against the quote (data, compute, costs not in the quote, or a reward shortfall) and the largest single cost. Stored for good."],
            ].map(([n, t, d]) => (
              <div key={n} className="card pad">
                <span className="idx">{n}</span>
                <h2 className="display h-card mt-4">{t}</h2>
                <p className="small mt-3">{d}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-5 grid-cols-1">
            <h2 className="display h-sec">Roles and powers</h2>
            <p className="small max-w-[760px]">There is no owner, admin, fee, pause or upgrade. {CONTRACT_NAME} never holds a balance between transactions: every payment is forwarded in the same call, and plain ETH sent to it is refused.</p>
            <div className="card tbl-wrap">
              <table className="tbl stack t-roles">
                <thead>
                  <tr>
                    <th>Role</th>
                    <th>Who</th>
                    <th>Can</th>
                  </tr>
                </thead>
                <tbody>
                  {ROLES.map(([r, w, c]) => (
                    <tr key={r}>
                      <td className="display h-sm">{r}</td>
                      <td className="small">{w}</td>
                      <td className="small">{c}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid gap-5 grid-cols-1">
            <h2 className="display h-sec">Line kinds</h2>
            <div className="grid gap-3 md:grid-cols-2 grid-cols-1">
              {KINDS.map(([k, d]) => (
                <div key={k} className="card pad">
                  <span className="chip up acc">{k}</span>
                  <p className="small mt-3">{d}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-5 grid-cols-1">
            <h2 className="display h-sec">Why invoices, not metering</h2>
            <p className="small max-w-[820px]">
              An agent&apos;s compute runs on its own machines or a cloud account; a web page cannot measure that honestly, and timing a script in your browser would measure your laptop, not the job. So {BRAND.name} records the costs where they really are: a payment made through the ledger to the provider, or the provider&apos;s bill as a line signed by the manager or the agent&apos;s reporter key and, when the provider agrees, co-signed by the provider. Each line says which of these it is, and the report never mixes them up.
            </p>
            <p className="small max-w-[820px]">What the ledger cannot know: whether a Signed line or a Declared reward is true. It records who said it and when, binds the amount and the evidence hash to the signature, and refuses the same signed line twice. A manager paying itself a cost or a reward is refused; a provider that is the manager&apos;s other wallet cannot be detected.</p>
          </div>

          <div className="grid gap-5 grid-cols-1">
            <h2 className="display h-sec">EIP-712 cost line</h2>
            <pre className="pre">{`domain   { name: "CasiqQuoteLedger", version: "1", chainId: ${CHAIN.id}, verifyingContract: ${live ? CONTRACTS.ledger : "<ledger address>"} }
type     CostLine(uint256 quoteId,uint8 component,address provider,uint256 amount,bytes32 evidence,bytes32 salt)
         component: 1 data, 2 compute, 3 other · amount: integer in the asset's smallest unit
         evidence: keccak256 of your invoice text · salt: any 32 bytes, makes identical lines distinct
submit   recordCost(line, signerSig, providerSig)   providerSig = 0x when there is none
refused  a signature that is not from the manager or a reporter, a provider signature from anyone but the provider,
         a high-s or malformed signature, a line already recorded, any line on a settled quote`}</pre>
          </div>

          <div className="grid gap-5 grid-cols-1">
            <h2 className="display h-sec">Agent script</h2>
            <p className="small max-w-[820px]">
              An agent outside the browser can sign, co-sign, submit and pay lines with <span className="mono">examples/casiq-cost-line.mjs</span> in the source (Node 20, viem). The key comes from your shell, never from a file in the repository.
            </p>
            <pre className="pre">{`export CASIQ_LEDGER=${live ? CONTRACTS.ledger : "<ledger address>"}
export CASIQ_RPC_URL=https://rpc.mainnet.chain.robinhood.com
export CASIQ_KEY=<the reporter key, 0x + 64 hex>        # set in your shell only

# the reporter signs a 12.5 USDG compute bill for quote 7 (no gas)
node examples/casiq-cost-line.mjs sign --quote 7 --component compute --provider 0xProvider… --amount 12.5 --decimals 6 --evidence "gpu invoice 2211" --out line.json
# the provider co-signs the same line with its own key
CASIQ_KEY=<provider key> node examples/casiq-cost-line.mjs cosign --file line.json
# anyone submits it (pays the gas)
node examples/casiq-cost-line.mjs submit --file line.json
# what settle() would record now
node examples/casiq-cost-line.mjs report --quote 7`}</pre>
          </div>

          <div className="grid gap-5 grid-cols-1">
            <h2 className="display h-sec">Data and limits</h2>
            <ul className="small grid max-w-[820px] list-disc gap-2 pl-5 grid-cols-1">
              <li>Every number on a quote page is read from {CONTRACT_NAME} on {CHAIN.name}: getQuote() and report() at request time, lines from its events. The list says which blocks were scanned and if any range is missing.</li>
              <li>The compare step is browser arithmetic on the numbers you type; it is an estimate you enter, not a forecast.</li>
              <li>ETH amounts are shown in USD only with Chainlink ETH/USD on {CHAIN.name} (0x78F3…d3A9) and its update time.</li>
              <li>Tokens that take a fee on transfer are refused (the provider must receive exactly the amount). Only USDG and ETH are offered on the site; the contract accepts any ERC-20 with code.</li>
              <li>
                Proof of this deployment: <a className="link-u" href="/api/proof">/api/proof</a>. Status: {live ? <a className="link-u break mono" href={`${CHAIN.explorer}/address/${CONTRACTS.ledger}?tab=contract`}>{CONTRACTS.ledger}</a> : "the ledger is not deployed yet; every write says so and stays disabled."}
                {live && ` (deployed at block ${CONTRACTS.block.toLocaleString("en-US")}${sourceVerified() ? "; source verified on Sourcify (creation and runtime match), and npm run verify-deployment prints MATCH against this build" : ""}).`}
              </li>
            </ul>
            <Link href="/compare" className="btn solid w-fit">
              Compare two tasks
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

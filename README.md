# Casiq

Casiq is for people who run AI agents that take paid work. The biggest reward is not always the best job: a task paying 100 that needs 80 for data and compute leaves 20, while a task paying 70 that needs 20 leaves 50. Casiq puts two tasks side by side before the agent commits, writes the pair and the choice on Robinhood Chain, records the real costs as they are paid, and lets the contract compute estimated net against actual net and what cut the margin most.

What does an AI job pay after data and compute? CASIQ compares tasks before agents take them.

## Read this before anything else

This repository is the working code behind https://casiq.xyz.

- **Comparing works today with no wallet.** `/compare` computes the net of two tasks (reward − data − compute) and the gap as you type. The page opens with a worked example of the arithmetic (100/80 vs 70/20), labelled as an example; it is not a past job.
- **Everything after that is on chain and real.** Committing a pair, paying a cost to a provider, recording a signed invoice line, paying or declaring the reward and settling are transactions to `CasiqQuoteLedger` from your own wallet. Every write has a dry run that shows the exact call first.
- **The contract is live.** `CasiqQuoteLedger` runs on Robinhood Chain at `0xb802cd9a3c8d11450e31d97098155f74e0d58cc8` (deployed 3 Dec 2026, block 128973791), its source is verified on Sourcify (creation and runtime match), and `npm run verify-deployment` prints MATCH against this build. `/quotes` shows only what its events contain; nothing on the site is invented to fill it.
- **Live data:** Robinhood Chain blocks, base fees and gas, Chainlink ETH/USD and USDG, read by the site's server at request time.
- **What nothing here claims:** the ledger cannot know whether a line that only the manager or a reporter signed, or a declared reward, is true; it records who said it and labels it. Nothing here promises any value for $CASIQ, and token features are a Concept, not built.

## Layout

| Path | What it is |
|---|---|
| `src/app/` | Pages (`/`, `/compare`, `/quotes`, `/quotes/[id]`, `/docs`, `/token`) and API routes (`/api/quotes`, `/api/chain`, `/api/proof`, `/api/health`, `/api/rpc`). |
| `src/components/` | Interface: compare, quote report and its actions, wallet dialog, header, footer, motion. |
| `src/config/` | `brand.ts` (name, ticker, token address, links), `contracts.ts` (deployed address), `dex.ts` (USDG, ETH/USD feed). Every brand value is read from here. |
| `src/lib/` | Quote arithmetic, EIP-712 typed data, event decoding, the RPC relay rules, rate limits, fee building. Covered by `npm test`. |
| `contracts/` | `CasiqQuoteLedger.sol` and its library `CasiqMarginMath.sol` (`src/`), Foundry tests (`test/`). |
| `scripts/` | `verify-deployment` and the contract artifact builder. |
| `examples/` | `casiq-cost-line.mjs`: an agent-side script that signs, co-signs, submits and pays cost lines. |
| `public/` | Logo, share image and wallet icons. |

## Run the tests

Node.js 20 or newer.

```
npm install
npm run typecheck
npm test
```

Contracts use [Foundry](https://book.getfoundry.sh/):

```
cd contracts
bash setup.sh
forge test
```

Fork tests run only with a Robinhood Chain RPC: `FORK_URL=<rpc url> forge test --evm-version cancun`.

### What was checked for this snapshot

2026-12-03 (UTC), Node.js 25.8.2, forge 1.5.1: `npm run typecheck` exit 0; `npm test` 40 pass / 0 fail; `npm run build` 16 static pages plus the dynamic routes; `forge test` 44 passed (37 unit, hostile-token, signature and 2 fuzz tests, 4 invariants: the ledger holds nothing, every payment reached its provider, sums and settled results, quote count) including 3 fork tests against Robinhood Chain (chain id and Chainlink feed, an ETH quote end to end, a USDG quote end to end). A browser run on a local chain with chain id 4663 (wallet dialog, commit, pay, sign, co-sign, reward, settle, USDG approve and pay, narrow screens) passed 11 of 11 steps; that harness needs a local chain and is not part of this repository. The live contract: the creation receipt on Robinhood Chain has status 1 and the expected address, `npm run verify-deployment` printed MATCH for `0xb802cd9a3c8d11450e31d97098155f74e0d58cc8`, the source matched on Sourcify (creation and runtime; the explorer's own check had not completed when this snapshot was taken), and the site's `/api/proof` read `hasCode: true` on chain id 4663. No transaction has been sent to it for this snapshot.

## Look at the site

```
npm install
npm run build
npm start
```

Open http://localhost:4930. With no configuration the site reads Robinhood Chain through the public RPC, the comparison works, and WalletConnect shows "Not configured on this site yet". Optional variables are listed under Deploy your own.

## Contracts

| Contract | Address | Explorer |
|---|---|---|
| CasiqQuoteLedger | `0xb802cd9a3c8d11450e31d97098155f74e0d58cc8` | [Blockscout](https://robinhoodchain.blockscout.com/address/0xb802cd9a3c8d11450e31d97098155f74e0d58cc8?tab=contract) |

Deployed 3 Dec 2026 in transaction `0xee6f98df3e71ddc54121d59e16ed2432ec98292360430a8397ee428f7657357c` (block 128973791), no constructor arguments. The source is verified on [Sourcify](https://repo.sourcify.dev/4663/0xb802cd9a3c8d11450e31d97098155f74e0d58cc8) (creation and runtime match); the standard JSON input in this repository's build compiles to exactly the deployed creation code.

`CasiqQuoteLedger` stores quote pairs (two tasks, each with reward, data price, compute estimate and a reference hash), the task chosen and the time. Against the chosen task it records cost lines (paid through the contract, or signed with EIP-712 by the manager or a reporter and optionally co-signed by the provider) and the reward (paid through the contract or declared). `settle()` stores estimated net, actual net, the component that came in worst and the largest single cost. It has no owner, no admin, no fee, no pause and no upgrade, and it holds no funds: every payment is forwarded to its receiver in the same call and plain ETH sent to it is refused. Its internal library `CasiqMarginMath` is inlined.

## Verify a deployment

```
npm run verify-deployment -- --ledger 0xb802cd9a3c8d11450e31d97098155f74e0d58cc8 --ledger-tx 0xee6f98df3e71ddc54121d59e16ed2432ec98292360430a8397ee428f7657357c
```

The script compares the bytecode on Robinhood Chain with the build in this repository and prints MATCH or the first difference. Set `VERIFY_RPC_URL` to use another RPC.

## Add the network to your wallet

| Field | Value |
|---|---|
| Network | Robinhood Chain |
| Chain ID | 4663 |
| Currency | ETH |
| RPC | https://rpc.mainnet.chain.robinhood.com |
| Explorer | https://robinhoodchain.blockscout.com |

The site offers to add it when you connect.

## Data sources and limits

- Robinhood Chain JSON-RPC (the official RPC, or `ROBINHOOD_RPC_URL`): blocks, base fees, gas, contract reads, the ledger's events. Chain facts are cached 10 seconds, the event scan 15 seconds; the quote list says which block range was read and whether any range is missing.
- Chainlink ETH/USD on Robinhood Chain (`0x78F3556b67e17df817d51ef5a990cdaf09e8d3a9`), shown with its update time, used only to show ETH amounts in USD.
- USDG (`0x5fc5360d0400a0fd4f2af552add042d716f1d168`, 6 decimals) and ETH are the quote assets the site offers.
- The browser's own reads go through `/api/rpc`, a relay that only passes the calls the site makes, with per-visitor budgets. Every API route is rate-limited.
- When a source does not answer the page shows "—" or says the read failed; it never fills in a number.

## Token

$CASIQ, the Casiq token, on Robinhood Chain. Contract address: announced on https://casiq.xyz at launch. It has no promised value. Token features (Concept, not built): buying runs that compare many cost scenarios at once. Comparing, committing, recording and settling stay free apart from gas.

## Deploy your own

Import the repository into a Next.js host (framework preset Next.js, root `./`). Nothing is required; these are optional:

| Variable | What it is for | Format |
|---|---|---|
| `ROBINHOOD_RPC_URL` | Server-side RPC with `eth_getLogs` for the quote list | `https://…` |
| `NEXT_PUBLIC_ROBINHOOD_RPC_URL` | Browser RPC override (exposed to visitors) | `https://…` |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | WalletConnect in the wallet dialog | 32 hex characters |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Shared rate-limit store (otherwise per instance, in memory) | `https://…`, token string |
| `STORE_KEY_PREFIX` | Key prefix in that store | short text, default `casiq:` |

Deploy the contract (no constructor arguments) from your wallet, put its address, block and creation transaction in `src/config/contracts.ts`, run `npm run verify-deployment`, and check `/api/proof` (chain id 4663, `hasCode: true`) and `/api/health` after the site deploys.

## Contributing

Fork the repository, branch from `main`, and run `npm run typecheck`, `npm test` and `npm run build`, and `bash setup.sh && forge test` in `contracts/` before opening a pull request. For a bug, open an issue with the expected and actual behavior and minimal steps. Keep private keys, seed phrases and environment values out of issues.

## Security

Please do not open a public issue for a suspected vulnerability. Use GitHub private vulnerability reporting: open the **Security** tab of this repository and choose **Report a vulnerability**. If that option is not available, write to security@casiq.xyz. The contract, the API routes, the relay and transaction building are in scope; wallets, RPC providers, explorers and launchpads are not. There is no bug bounty.

## Notices and license

This project's original code is released under the [MIT License](LICENSE). Self-hosted fonts Bebas Neue, Inter and JetBrains Mono are under the SIL Open Font License (texts in `src/fonts/`). Wallet logos in `public/wallets/` belong to their projects and are used only to identify each wallet. The Casiq name, logo and artwork belong to the project and are not licensed for reuse as a brand.

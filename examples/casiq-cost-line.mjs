#!/usr/bin/env node
// Casiq cost-line tool for an agent or a provider outside the browser (Node 20+, viem).
//
//   sign     --quote <id> --component data|compute|other --provider 0x.. --amount 12.5 [--decimals 6] [--evidence "invoice 42"] [--out line.json]
//            The manager or a reporter of the quote signs a cost line (EIP-712). Nothing is sent; the file can be handed on.
//   cosign   --file line.json      The provider adds its own signature over the same line (marks it confirmed on chain).
//   submit   --file line.json      Anyone sends recordCost(line, signerSig, providerSig) and pays the gas.
//   pay      --quote <id> --component .. --provider 0x.. --amount 0.001 [--evidence ..]   (ETH quotes) payCost: the ETH goes to the provider now.
//   report   --quote <id>          Reads the quote and the result settle() would record right now.
//
// Environment (set in your shell, never in a file in this repository):
//   CASIQ_KEY        private key of the wallet that signs or sends (0x + 64 hex)
//   CASIQ_LEDGER     address of CasiqQuoteLedger
//   CASIQ_RPC_URL    Robinhood Chain RPC (default https://rpc.mainnet.chain.robinhood.com)
import { readFileSync, writeFileSync } from "node:fs";
import { createPublicClient, createWalletClient, defineChain, http, getAddress, isAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { buildLine, COMPONENTS, digestOf, domain, fromFile, parseUnitsExact, textHash, toFile, TYPES } from "./cost-line-lib.mjs";

const ABI = [
  { type: "function", name: "recordCost", stateMutability: "nonpayable", inputs: [{ name: "c", type: "tuple", components: TYPES.CostLine }, { name: "signerSig", type: "bytes" }, { name: "providerSig", type: "bytes" }], outputs: [] },
  { type: "function", name: "payCost", stateMutability: "payable", inputs: [{ name: "id", type: "uint256" }, { name: "component", type: "uint8" }, { name: "provider", type: "address" }, { name: "amount", type: "uint256" }, { name: "evidence", type: "bytes32" }], outputs: [] },
  { type: "function", name: "report", stateMutability: "view", inputs: [{ name: "id", type: "uint256" }], outputs: [{ type: "int256" }, { type: "int256" }, { type: "uint8" }, { type: "uint256" }, { type: "uint8" }] },
  { type: "function", name: "usedLine", stateMutability: "view", inputs: [{ type: "bytes32" }], outputs: [{ type: "bool" }] },
];

const [cmd, ...rest] = process.argv.slice(2);
const opt = (n, d) => (rest.includes(`--${n}`) ? rest[rest.indexOf(`--${n}`) + 1] : d);
const RPC = process.env.CASIQ_RPC_URL || "https://rpc.mainnet.chain.robinhood.com";
const LEDGER = process.env.CASIQ_LEDGER;
const die = (m) => {
  console.error(m);
  process.exit(2);
};
if (!cmd || !["sign", "cosign", "submit", "pay", "report"].includes(cmd)) die("usage: casiq-cost-line.mjs sign|cosign|submit|pay|report [options] (see the header of this file)");
if (!LEDGER || !isAddress(LEDGER)) die("set CASIQ_LEDGER to the CasiqQuoteLedger address");

const pub = createPublicClient({ transport: http(RPC) });
const chainId = await pub.getChainId();
const chain = defineChain({ id: chainId, name: `chain ${chainId}`, nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: [RPC] } } });
const account = () => {
  const k = process.env.CASIQ_KEY;
  if (!k || !/^0x[0-9a-fA-F]{64}$/.test(k)) die("set CASIQ_KEY (0x + 64 hex) in your shell");
  return privateKeyToAccount(k);
};
const sign = (line) => account().signTypedData({ domain: domain(LEDGER, chainId), types: TYPES, primaryType: "CostLine", message: line });

if (cmd === "sign") {
  const line = buildLine({ quote: opt("quote"), component: opt("component"), provider: opt("provider"), amount: opt("amount"), decimals: opt("decimals", "6"), evidence: opt("evidence", "") });
  const signerSig = await sign(line);
  const text = toFile(line, { signerSig, signer: account().address, digest: digestOf(LEDGER, chainId, line), ledger: getAddress(LEDGER), chainId });
  const out = opt("out");
  if (out) writeFileSync(out, text + "\n");
  console.log(out ? `signed line written to ${out}` : text);
} else if (cmd === "cosign") {
  const file = opt("file") ?? die("--file line.json");
  const j = JSON.parse(readFileSync(file, "utf8"));
  const { line } = fromFile(JSON.stringify(j));
  if (getAddress(line.provider) !== account().address) die(`this key is ${account().address}, the line names provider ${line.provider}`);
  j.providerSig = await sign(line);
  writeFileSync(file, JSON.stringify(j, null, 2) + "\n");
  console.log(`provider signature added to ${file}`);
} else if (cmd === "submit") {
  const file = opt("file") ?? die("--file line.json");
  const { line, signerSig, providerSig } = fromFile(readFileSync(file, "utf8"));
  if (!signerSig) die("the file has no signerSig: run sign first");
  if (await pub.readContract({ address: LEDGER, abi: ABI, functionName: "usedLine", args: [digestOf(LEDGER, chainId, line)] })) die("this line is already recorded");
  const wallet = createWalletClient({ account: account(), chain, transport: http(RPC) });
  const hash = await wallet.writeContract({ address: LEDGER, abi: ABI, functionName: "recordCost", args: [line, signerSig, providerSig ?? "0x"] });
  const r = await pub.waitForTransactionReceipt({ hash });
  console.log(`recordCost ${r.status} in block ${r.blockNumber}: ${hash}`);
  if (r.status !== "success") process.exit(1);
} else if (cmd === "pay") {
  const c = COMPONENTS[String(opt("component")).toLowerCase()] ?? die("--component data|compute|other");
  const provider = opt("provider");
  if (!isAddress(provider)) die("--provider must be an address");
  const amount = parseUnitsExact(opt("amount"), 18);
  const wallet = createWalletClient({ account: account(), chain, transport: http(RPC) });
  const hash = await wallet.writeContract({ address: LEDGER, abi: ABI, functionName: "payCost", args: [BigInt(opt("quote")), c, getAddress(provider), amount, textHash(opt("evidence", ""))], value: amount });
  const r = await pub.waitForTransactionReceipt({ hash });
  console.log(`payCost ${r.status} in block ${r.blockNumber}: ${hash}`);
  if (r.status !== "success") process.exit(1);
} else if (cmd === "report") {
  const [est, act, cut, cutAmount, largest] = await pub.readContract({ address: LEDGER, abi: ABI, functionName: "report", args: [BigInt(opt("quote"))] });
  console.log(JSON.stringify({ quote: opt("quote"), estimatedNet: est.toString(), actualNet: act.toString(), cut, cutAmount: cutAmount.toString(), largest }, null, 2));
}

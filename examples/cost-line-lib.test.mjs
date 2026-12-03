import { test } from "node:test";
import assert from "node:assert/strict";
import { privateKeyToAccount } from "viem/accounts";
import { recoverTypedDataAddress } from "viem";
import { buildLine, digestOf, domain, fromFile, parseUnitsExact, toFile, TYPES } from "./cost-line-lib.mjs";

const LEDGER = "0x00000000000000000000000000000000000000c1";

test("parses amounts exactly and refuses junk", () => {
  assert.equal(parseUnitsExact("12.5", 6), 12_500_000n);
  assert.throws(() => parseUnitsExact("1.0000001", 6));
  assert.throws(() => parseUnitsExact("-1", 6));
});

test("builds, signs, round-trips and recovers a line", async () => {
  const acct = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");
  const line = buildLine({ quote: "3", component: "compute", provider: "0x00000000000000000000000000000000000000aa", amount: "1.25", decimals: 6, evidence: "gpu bill 77", salt: `0x${"22".repeat(32)}` });
  assert.equal(line.component, 2);
  assert.equal(line.amount, 1_250_000n);
  const sig = await acct.signTypedData({ domain: domain(LEDGER, 4663), types: TYPES, primaryType: "CostLine", message: line });
  const back = fromFile(toFile(line, { signerSig: sig }));
  assert.deepEqual(back.line, line);
  const who = await recoverTypedDataAddress({ domain: domain(LEDGER, 4663), types: TYPES, primaryType: "CostLine", message: back.line, signature: back.signerSig });
  assert.equal(who, acct.address);
  assert.match(digestOf(LEDGER, 4663, line), /^0x[0-9a-f]{64}$/);
});

test("refuses bad options", () => {
  const ok = { quote: "1", component: "data", provider: "0x00000000000000000000000000000000000000aa", amount: "1", decimals: 6 };
  assert.throws(() => buildLine({ ...ok, component: "gpu" }));
  assert.throws(() => buildLine({ ...ok, provider: "0x12" }));
  assert.throws(() => buildLine({ ...ok, quote: "x" }));
  assert.throws(() => buildLine({ ...ok, amount: "0" }));
});

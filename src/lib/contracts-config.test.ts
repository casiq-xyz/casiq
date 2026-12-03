import { test } from "node:test";
import assert from "node:assert/strict";
import { CONTRACTS, ledgerLive, sourceVerified } from "@/config/contracts";

test("the live ledger is configured with its creation block and tx, and is marked source verified", () => {
  assert.equal(CONTRACTS.ledger, "0xb802cd9a3c8d11450e31d97098155f74e0d58cc8");
  assert.equal(CONTRACTS.block, 128973791);
  assert.match(CONTRACTS.tx, /^0x[0-9a-f]{64}$/);
  assert.equal(ledgerLive(), true);
  assert.equal(sourceVerified(), true);
});

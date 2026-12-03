import { CHAIN } from "@/config/brand";
import { allowPublic, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { memo, rpcBatch } from "@/lib/server/chainread";
import { ok } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

/*
 * GET /api/health: a short liveness answer (chain id from the RPC and the build's commit). The probe is memoised for 10 s and
 * runs one at a time, so a burst of requests costs one RPC call. The full picture, with the contract and events, is /api/proof.
 */
const probe = memo<number | null>(10_000, async () => {
  const r = await rpcBatch<string>([{ method: "eth_chainId", params: [] }]);
  return typeof r[0] === "string" ? Number(BigInt(r[0])) : null;
});

export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "health", 30, 600))) return tooMany();
  const chainId = await probe("chain").catch(() => null);
  return ok(
    {
      ok: chainId === CHAIN.id,
      chainId,
      expectedChainId: CHAIN.id,
      commit: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.NEXT_PUBLIC_COMMIT ?? null,
      proof: "/api/proof",
    },
    10,
  );
}

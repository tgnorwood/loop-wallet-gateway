import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ log: [] as string[], tokens: [] as Record<string, unknown>[], rpc: vi.fn() }));

// A stand-in database: records what is written, in order, and answers the two reads.
vi.mock("@/integrations/supabase/client.server", () => {
  const from = (table: string) => {
    let patch: Record<string, unknown> | null = null;
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "not", "order"]) q[m] = () => q;
    q["update"] = (p: Record<string, unknown>) => { patch = p; return q; };
    q["limit"] = () => Promise.resolve({ data: h.tokens });
    q["maybeSingle"] = () => Promise.resolve({ data: { tx_hash: "0xfeed" } });
    q["then"] = (done: (v: unknown) => unknown) => { if (patch) h.log.push(`${table}:${Object.keys(patch).join("+")}=${String(patch["synced_block"] ?? "")}`); return done({ error: null }); };
    return q;
  };
  return { supabaseAdmin: { from, rpc: async () => ({}) } };
});
vi.mock("@/lib/wallet/rpc.server", () => ({ rpcCall: h.rpc }));

const token = { id: "t1", address: "0x1", created_tx: "tx1", synced_block: null, sync_target_block: null, sync_continuation: null };

describe("recording a new token's history", () => {
  beforeEach(() => {
    h.log.length = 0;
    h.tokens = [{ ...token }];
    h.rpc.mockReset().mockImplementation(async (method: string) => {
      h.log.push(`rpc:${method}`);
      if (method === "starknet_blockNumber") return 1000;
      if (method === "starknet_getTransactionReceipt") return { block_number: 900 };
      return { events: [] };
    });
  });

  it("starts from the creation transaction's block, without searching the chain", async () => {
    const { syncTokens } = await import("@/lib/wallet/token-sync.server");
    await syncTokens(8_000);
    expect(h.log).toContain("tokens:synced_block=899");
    expect(h.log).not.toContain("rpc:starknet_getClassHashAt");
  });

  it("moves the token to the back of the queue before any slow work, so a cut-off run blocks nothing", async () => {
    const { syncTokens } = await import("@/lib/wallet/token-sync.server");
    await syncTokens(8_000);
    expect(h.log.indexOf("tokens:synced_at=")).toBeGreaterThan(-1);
    expect(h.log.indexOf("tokens:synced_at=")).toBeLessThan(h.log.indexOf("rpc:starknet_getTransactionReceipt"));
  });
});

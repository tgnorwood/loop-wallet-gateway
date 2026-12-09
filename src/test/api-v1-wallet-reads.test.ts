import { beforeEach, describe, expect, it, vi } from "vitest";
import { dispatchV1 } from "@/lib/wallet/api-v1.server";

type Row = Record<string, unknown>;
const state = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, balances: new Map<string, string>(), appId: "app-press" }));

// A small stand-in for the database API, including its habit of returning at most 1,000 rows.
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from(table: string) {
      let rows: Row[] = [...(state.tables[table] ?? [])];
      let one = false;
      const q = {
        select: () => q,
        order: () => q,
        eq: (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] === v)), q),
        in: (c: string, v: unknown[]) => ((rows = rows.filter((r) => v.includes(r[c]))), q),
        not: (c: string) => ((rows = rows.filter((r) => r[c] !== null)), q),
        limit: (n: number) => ((rows = rows.slice(0, n)), q),
        range: (from: number, to: number) => ((rows = rows.slice(from, to + 1)), q),
        maybeSingle: () => ((one = true), q),
        then: (done: (x: unknown) => unknown) => done({ data: one ? (rows[0] ?? null) : rows.slice(0, 1000), error: null }),
      };
      return q;
    },
  },
}));
vi.mock("@/lib/wallet/service.server", () => ({
  appFromKey: async () => ({ id: state.appId, api_enabled: true }),
  audit: async () => {},
  rateLimit: async () => {},
  ApiError: class extends Error {},
}));
vi.mock("@/lib/wallet/engine.server", () => ({ EngineError: class extends Error { constructor(public status: number, public code: string, message: string) { super(message); } } }));
vi.mock("@/lib/wallet/core/core", () => ({
  NETWORKS: { sepolia: {} },
  readers: () => ({ tokenBalance: async (t: string) => state.balances.get(t) ?? "0", nftOwner: async () => "0x1" }),
}));

const W = "11111111-1111-4111-8111-111111111111";
const get = async (path: string) => {
  const res = await dispatchV1(new Request(`https://hub.test/api/public/v1/${path}`, { headers: { authorization: "Bearer lwk_test" } }), path);
  return { status: res.status, body: await res.json() };
};
const token = (i: number, app_id = "app-do") => ({ id: `t${i}`, app_id, name: `Token ${i}`, symbol: `T${i}`, address: `0xt${i}`, decimals: 18, network: "sepolia" });
let n = 0;

beforeEach(() => {
  // A fresh address each time so the short balance cache never carries over between tests.
  const address = `0x${++n}`;
  state.appId = "app-press";
  state.balances = new Map();
  state.tables = {
    wallets: [{ id: W, app_id: "app-press", address, network: "sepolia" }],
    wallet_app_links: [],
    registered_apps: [{ id: "app-do", name: "Loop Do" }, { id: "app-fans", name: "Loop Fans" }],
    tokens: [],
    nfts: [],
  };
});

describe("GET /wallets/:id/balances", () => {
  it("adds the token name and issuing app, and keeps the existing fields", async () => {
    state.tables["tokens"] = [token(1), token(2)];
    state.balances.set("0xt1", "12500000000000000000");
    const { body } = await get(`wallets/${W}/balances`);
    expect(body.tokens).toEqual([{ tokenId: "t1", symbol: "T1", address: "0xt1", balance: "12.5", balanceRaw: "12500000000000000000", name: "Token 1", app: "Loop Do" }]);
  });
  it("finds holdings past the first 100 and the first 1,000 tokens", async () => {
    state.tables["tokens"] = Array.from({ length: 1005 }, (_, i) => token(i));
    state.balances.set("0xt150", "1").set("0xt1004", "1");
    const { body } = await get(`wallets/${W}/balances`);
    expect(body.tokens.map((t: Row) => t["tokenId"])).toEqual(["t150", "t1004"]);
  });
  it("says null when the issuing app has no row", async () => {
    state.tables["tokens"] = [token(1, "app-gone")];
    state.balances.set("0xt1", "1");
    expect((await get(`wallets/${W}/balances`)).body.tokens[0].app).toBeNull();
  });
});

describe("GET /wallets/:id/nfts", () => {
  it("adds the collection name and issuing app", async () => {
    state.tables["nfts"] = [{ owner_wallet_id: W, collection_id: "c1", token_id: "1", token_uri: "ipfs://x", attributes: [], media: [], frozen: false, collections: { address: null, name: "Gig Posters", app_id: "app-fans" } }];
    const { body } = await get(`wallets/${W}/nfts`);
    expect(body).toEqual([{ collectionId: "c1", tokenId: "1", tokenUri: "ipfs://x", attributes: [], media: [], frozen: false, collectionName: "Gig Posters", app: "Loop Fans" }]);
  });
});

describe("who may read a wallet", () => {
  it.each(["balances", "nfts"])("hides %s from an app that neither created nor is linked to it", async (what) => {
    state.appId = "app-stranger";
    expect((await get(`wallets/${W}/${what}`)).status).toBe(404);
  });
  it.each(["balances", "nfts"])("lets a linked app read %s", async (what) => {
    state.appId = "app-fans";
    state.tables["wallet_app_links"] = [{ app_id: "app-fans", wallet_id: W }];
    expect((await get(`wallets/${W}/${what}`)).status).toBe(200);
  });
});

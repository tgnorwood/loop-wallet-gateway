import { createServerFn } from "@tanstack/react-start";
import { allRows } from "./paging";

/** Aggregate, non-personal numbers for the public dashboard. No emails, no user ids, no private data. */
export type PublicStats = {
  asOf: string;
  network: string;
  totals: { wallets: number; accountsDeployed: number; tokens: number; collections: number; nfts: number; transfers: number; holders: number; sponsoredTx: number; apps: number };
  walletsByDay: { day: string; n: number }[];
  txByDay: { day: string; type: string; n: number }[];
  topTokens: { name: string; symbol: string; address: string | null; holders: number; transfers: number }[];
  recent: { txHash: string; block: number; from: string; to: string; amount: string; symbol: string }[];
};

/** What has to be read from Starknet itself. Slower, so the page asks for it separately and never waits on it. */
export type PublicTimeline = {
  latestBlock: number | null;
  /** Token transfers grouped by the date of the blocks they happened in. */
  transfersByDay: { day: string; n: number }[];
  /** When each token was deployed on Starknet (first on-chain event, or creation time for API-made tokens). */
  tokensByDay: { day: string; n: number; names: string[] }[];
};

const BLOCK_BUCKET = 10_000;
type Core = { stats: PublicStats; transfersByBlock: { block: number; n: number }[] };
type Series = Pick<PublicTimeline, "transfersByDay" | "tokensByDay">;
let cache: { at: number; value: Core } | null = null;
let timeline: { at: number; complete: boolean; value: Series } | null = null;
let head: { at: number; value: import("./chain-time.server").Head } | null = null;

/** Date-based series built from block timestamps. Slow-changing, so it is cached for minutes. */
async function buildTimeline(db: Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"], buckets: { block: number; n: number }[], chainHead: import("./chain-time.server").Head | null): Promise<Series> {
  if (timeline && Date.now() - timeline.at < (timeline.complete ? 5 * 60_000 : 20_000)) return timeline.value;
  const { estimateTimes, dayOf } = await import("./chain-time.server");

  // First on-chain event per token = when it was deployed (the initial mint). API-made tokens use their creation time.
  const { data: toks } = await db.from("tokens").select("id,name,symbol,created_at,imported_from").eq("is_test", false).limit(400);
  const firstBlock = new Map<string, number>();
  let i = 0;
  await Promise.all(Array.from({ length: 10 }, async () => {
    while (i < (toks?.length ?? 0)) {
      const t = toks![i++]!;
      if (!t.imported_from) continue;
      const { data: e } = await db.from("chain_events").select("block_number").eq("token_id", t.id).order("block_number", { ascending: true }).limit(1).maybeSingle();
      if (e) firstBlock.set(t.id, Number(e.block_number));
    }
  }));

  // One lookup per 100,000 blocks, nearly all of them already known: the day each transfer falls on is unchanged.
  const { times, complete } = await estimateTimes([...buckets.map((b) => b.block), ...firstBlock.values()], 100_000, 6_000, { head: chainHead ?? undefined, chart: true });

  const perDay = new Map<string, number>();
  for (const b of buckets) { const ts = times.get(b.block); if (ts !== undefined) perDay.set(dayOf(ts), (perDay.get(dayOf(ts)) ?? 0) + b.n); }
  const transfersByDay = [...perDay].map(([day, n]) => ({ day, n })).sort((a, b) => a.day.localeCompare(b.day));

  const tokDay = new Map<string, string[]>();
  for (const t of toks ?? []) {
    const fb = firstBlock.get(t.id);
    const ts = fb !== undefined ? times.get(fb) : undefined;
    const day = ts !== undefined ? dayOf(ts) : t.imported_from ? null : t.created_at.slice(0, 10);
    if (!day) continue;
    tokDay.set(day, [...(tokDay.get(day) ?? []), t.symbol || t.name]);
  }
  const tokensByDay = [...tokDay].map(([day, names]) => ({ day, n: names.length, names: names.slice(0, 5) })).sort((a, b) => a.day.localeCompare(b.day));

  const value = { transfersByDay, tokensByDay };
  // Without the chain head the newest days cannot be placed, so try again soon.
  timeline = { at: Date.now(), complete: complete && !!chainHead, value };
  return value;
}

async function compute(): Promise<Core> {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const num = (v: unknown) => Number(v ?? 0);

  // Preferred: one database function does the grouping (see docs/lovable-db-changes.md). Falls back to plain queries.
  type Agg = { totals: Record<string, number>; wallets_by_day: { day: string; n: number }[]; tx_by_day: { day: string; type: string; n: number }[]; transfers_by_bucket: { b: number; bucket?: number; n: number }[] };
  let agg: Agg | null = null;
  // Give up on it quickly if it is slow: the database cuts it off at 8 seconds anyway, and the queries below do the job.
  const call = (db.rpc as unknown as (n: string) => { abortSignal: (s: AbortSignal) => PromiseLike<{ data: Agg | null; error: unknown }> }).bind(db);
  const r = await call("public_dashboard_stats").abortSignal(AbortSignal.timeout(3_000));
  if (!r.error && r.data) agg = r.data;

  let totals: PublicStats["totals"];
  let walletsByDay: PublicStats["walletsByDay"] = [];
  let txByDay: PublicStats["txByDay"] = [];
  let transfersByBlock: Core["transfersByBlock"] = [];

  if (agg) {
    const t = agg.totals;
    totals = { wallets: num(t["wallets"]), accountsDeployed: num(t["accounts_deployed"]), tokens: num(t["tokens"]), collections: num(t["collections"]), nfts: num(t["nfts"]), transfers: num(t["transfers"]), holders: num(t["holders"]), sponsoredTx: num(t["sponsored_tx"]), apps: num(t["apps"]) };
    walletsByDay = (agg.wallets_by_day ?? []).map((x) => ({ day: String(x.day), n: num(x.n) }));
    txByDay = (agg.tx_by_day ?? []).map((x) => ({ day: String(x.day), type: String(x.type), n: num(x.n) }));
    transfersByBlock = (agg.transfers_by_bucket ?? []).map((x) => ({ block: num(x.bucket ?? x.b) * BLOCK_BUCKET, n: num(x.n) }));
  } else {
    const head = (q: PromiseLike<{ count: number | null }>) => q.then((x) => x.count ?? 0);
    const since = new Date(Date.now() - 60 * 864e5).toISOString();
    const [wallets, deployed, tokens, collections, nfts, transfers, confirmed, executed, apps, tokRows, wRows, tRows, eRows] = await Promise.all([
      head(db.from("wallets").select("id", { count: "exact", head: true }).is("retired_at", null)),
      head(db.from("wallets").select("id", { count: "exact", head: true }).eq("deployed", true).is("retired_at", null)),
      head(db.from("tokens").select("id", { count: "exact", head: true }).eq("is_test", false)),
      head(db.from("collections").select("id", { count: "exact", head: true }).eq("is_test", false)),
      head(db.from("nfts").select("id", { count: "exact", head: true })),
      head(db.from("chain_events").select("id", { count: "exact", head: true })),
      head(db.from("transactions").select("id", { count: "exact", head: true }).eq("status", "confirmed")),
      head(db.from("audit_logs").select("id", { count: "exact", head: true }).eq("action", "executed_transaction").abortSignal(AbortSignal.timeout(2_000))),
      head(db.from("registered_apps").select("id", { count: "exact", head: true }).is("revoked_at", null).eq("sandbox", false)),
      db.from("tokens").select("holder_count").eq("is_test", false).limit(1000),
      allRows((f, t) => db.from("wallets").select("created_at").order("created_at").order("id").range(f, t)),
      allRows((f, t) => db.from("transactions").select("created_at,type").eq("status", "confirmed").gte("created_at", since).order("created_at").order("id").range(f, t)),
      allRows((f, t) => db.from("chain_events").select("block_number").order("block_number").order("id").range(f, t)),
    ]);
    totals = { wallets, accountsDeployed: deployed, tokens, collections, nfts, transfers, holders: (tokRows.data ?? []).reduce((s, x) => s + num(x.holder_count), 0), sponsoredTx: confirmed + executed, apps };
    const wd = new Map<string, number>();
    for (const w of wRows) { const d = w.created_at.slice(0, 10); wd.set(d, (wd.get(d) ?? 0) + 1); }
    walletsByDay = [...wd].map(([day, n]) => ({ day, n })).sort((a, b) => a.day.localeCompare(b.day));
    const td = new Map<string, number>();
    for (const x of tRows) { const k = `${x.created_at.slice(0, 10)}|${x.type}`; td.set(k, (td.get(k) ?? 0) + 1); }
    txByDay = [...td].map(([k, n]) => ({ day: k.split("|")[0]!, type: k.split("|")[1]!, n })).sort((a, b) => a.day.localeCompare(b.day));
    const bk = new Map<number, number>();
    for (const e of eRows) { const b = Math.floor(num(e.block_number) / BLOCK_BUCKET); bk.set(b, (bk.get(b) ?? 0) + 1); }
    transfersByBlock = [...bk].sort((a, b) => a[0] - b[0]).map(([b, n]) => ({ block: b * BLOCK_BUCKET, n }));
  }

  const [top, recent] = await Promise.all([
    db.from("tokens").select("name,symbol,address,holder_count,event_count").eq("is_test", false).order("event_count", { ascending: false }).limit(8),
    db.from("chain_events").select("tx_hash,block_number,from_address,to_address,amount,tokens(symbol)").order("block_number", { ascending: false }).limit(12),
  ]);

  return {
    transfersByBlock,
    stats: {
      asOf: new Date().toISOString(), network: "Starknet Sepolia", totals, walletsByDay, txByDay,
      topTokens: (top.data ?? []).map((t) => ({ name: t.name, symbol: t.symbol, address: t.address, holders: num(t.holder_count), transfers: num(t.event_count) })),
      recent: (recent.data ?? []).map((e) => ({ txHash: e.tx_hash, block: num(e.block_number), from: e.from_address, to: e.to_address, amount: String(e.amount), symbol: (e.tokens as unknown as { symbol: string } | null)?.symbol ?? "" })),
    },
  };
}

async function core(): Promise<Core> {
  if (cache && Date.now() - cache.at < 20_000) return cache.value;
  const value = await compute();
  cache = { at: Date.now(), value };
  return value;
}

export const getPublicStats = createServerFn({ method: "POST" }).handler(async () => (await core()).stats);

export const getPublicTimeline = createServerFn({ method: "POST" }).handler(async (): Promise<PublicTimeline> => {
  const [{ transfersByBlock }, { supabaseAdmin: db }, { headBlock }] = await Promise.all([
    core(), import("@/integrations/supabase/client.server"), import("./chain-time.server"),
  ]);
  if (!head || Date.now() - head.at > 20_000) {
    const fresh = await headBlock();
    if (fresh) head = { at: Date.now(), value: fresh };
  }
  const series = await buildTimeline(db, transfersByBlock, head?.value ?? null);
  return { latestBlock: head?.value.block ?? null, ...series };
});

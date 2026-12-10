import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeftRight, Boxes, Coins, Fuel, Image as ImageIcon, KeyRound, Rocket, ShieldCheck, Users, Wallet, Zap } from "lucide-react";
import { getPublicStats, getPublicTimeline, type PublicStats, type PublicTimeline } from "@/lib/wallet/public-stats.functions";
import { fromBaseUnits } from "@/lib/wallet/chain-rules";
import { Skeleton } from "@/components/ui/skeleton";
import { COLORS, label, nf } from "./dashboard-format";

const charts = () => import("./DashboardCharts");
const GrowthChart = lazy(() => charts().then((m) => ({ default: m.GrowthChart })));
const MixChart = lazy(() => charts().then((m) => ({ default: m.MixChart })));
const TransfersChart = lazy(() => charts().then((m) => ({ default: m.TransfersChart })));
const TokensChart = lazy(() => charts().then((m) => ({ default: m.TokensChart })));
const ActionsChart = lazy(() => charts().then((m) => ({ default: m.ActionsChart })));

const short = (a: string) => (a.length > 16 ? `${a.slice(0, 8)}…${a.slice(-6)}` : a);
const voyager = (kind: "tx" | "contract", v: string) => `https://sepolia.voyager.online/${kind}/${v}`;
const [C1, C2] = COLORS as [string, string, ...string[]];

function useCountUp(target: number, ms = 1100) {
  const [v, setV] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { setV(target); return undefined; }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      from.current = Math.round(a + (target - a) * eased); // so a newer number carries on from here, not from the start
      setV(from.current);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

function Counter({ value, className }: { value: number; className?: string }) {
  const v = useCountUp(value);
  return <span className={className}>{nf.format(v)}</span>;
}

function Card({ title, subtitle, children, className = "" }: { title: string; subtitle?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border bg-card/60 p-5 shadow-sm backdrop-blur ${className}`}>
      <h3 className="font-semibold">{title}</h3>
      {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

const Empty = ({ children, tall = "h-56" }: { children: React.ReactNode; tall?: string }) => (
  <div className={`grid ${tall} place-items-center rounded-xl border border-dashed text-sm text-muted-foreground`}>{children}</div>
);

/** A chart's space: a placeholder until its numbers (`rows`) and the charting code have both arrived. */
function Plot<T>({ rows, min = 1, empty, tall = "h-64", children }: { rows: T[] | undefined; min?: number; empty: string; tall?: string; children: (rows: T[]) => React.ReactNode }) {
  const waiting = <Skeleton className={`${tall} w-full rounded-xl`} />;
  if (!rows) return waiting;
  if (rows.length < min) return <Empty tall={tall}>{empty}</Empty>;
  return <div className={tall}><Suspense fallback={waiting}>{children(rows)}</Suspense></div>;
}

const Rows = ({ n }: { n: number }) => <div className="space-y-3">{Array.from({ length: n }, (_, i) => <Skeleton key={i} className="h-9 w-full" />)}</div>;

function Kpi({ icon: Icon, label: l, value, hint, tone }: { icon: typeof Wallet; label: string; value: number | undefined; hint?: string; tone: number }) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border bg-card/60 p-4 backdrop-blur transition-colors hover:bg-card">
      <div className="absolute -right-6 -top-6 h-20 w-20 rounded-full opacity-20 blur-2xl transition-opacity group-hover:opacity-40" style={{ background: COLORS[tone % COLORS.length] }} />
      <div className="flex items-center gap-2 text-xs text-muted-foreground"><Icon className="h-4 w-4" style={{ color: COLORS[tone % COLORS.length] }} />{l}</div>
      <div className="mt-2 text-3xl font-semibold tracking-tight">{value === undefined ? <Skeleton className="h-9 w-20" /> : <Counter value={value} />}</div>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Headline({ value, children }: { value: number | undefined; children: React.ReactNode }) {
  return (
    <div>
      {value === undefined ? <Skeleton className="h-10 w-32 sm:h-12" /> : <Counter value={value} className="block text-4xl font-bold tracking-tight sm:text-5xl" />}
      <p className="mt-1 text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

// The last numbers seen are kept in the browser, so a return visit shows them at once while fresh ones load.
const SAVED_KEY = "lw:dashboard:v1";
type Saved = { stats?: PublicStats; timeline?: PublicTimeline };

function readSaved(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(SAVED_KEY) ?? "null") as Saved | null;
    return v?.stats?.totals && Date.now() - Date.parse(v.stats.asOf) < 7 * 864e5 ? v : {};
  } catch { return {}; }
}

export function PublicDashboard() {
  const fetchStats = useServerFn(getPublicStats);
  const fetchTimeline = useServerFn(getPublicTimeline);
  const stats = useQuery({ queryKey: ["public-stats"], queryFn: () => fetchStats(), refetchInterval: 30_000, staleTime: 15_000 });
  // Asked for at the same time, but nothing else waits for it.
  const timeline = useQuery({ queryKey: ["public-timeline"], queryFn: () => fetchTimeline(), refetchInterval: 30_000, staleTime: 15_000 });
  const [saved, setSaved] = useState<Saved>({});

  useEffect(() => { setSaved(readSaved()); void charts(); }, []);
  useEffect(() => {
    if (!stats.data) return;
    try { localStorage.setItem(SAVED_KEY, JSON.stringify({ stats: stats.data, timeline: timeline.data ?? readSaved().timeline })); }
    catch { /* storage unavailable: nothing to remember */ }
  }, [stats.data, timeline.data]);

  const s = stats.data ?? saved.stats;
  const tl = timeline.data ?? saved.timeline;

  if (stats.error && !s) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-16 text-center">
        <p className="text-muted-foreground">The live numbers could not be loaded.</p>
        <button className="mt-3 rounded-md border px-3 py-1.5 text-sm hover:bg-secondary" onClick={() => void stats.refetch()}>Try again</button>
      </main>
    );
  }
  return <Page s={s} tl={tl} fresh={!!stats.data} datesFailed={!!timeline.error && !tl} />;
}

function Page({ s, tl, fresh, datesFailed }: { s: PublicStats | undefined; tl: PublicTimeline | undefined; fresh: boolean; datesFailed: boolean }) {
  const t = s?.totals;
  const network = s?.network ?? "Starknet Sepolia";

  const growth = useMemo(() => {
    if (!s) return undefined;
    let run = 0;
    return s.walletsByDay.map((d) => ({ day: d.day, new: d.n, total: (run += d.n) }));
  }, [s]);

  const { txRows, txTypes, mix } = useMemo(() => {
    if (!s) return { txRows: undefined, txTypes: [] as string[], mix: undefined };
    const days = [...new Set(s.txByDay.map((x) => x.day))].sort();
    const types = [...new Set(s.txByDay.map((x) => x.type))];
    const rows = days.map((day) => {
      const row: Record<string, string | number> = { day };
      for (const ty of types) row[ty] = s.txByDay.find((x) => x.day === day && x.type === ty)?.n ?? 0;
      return row;
    });
    const m = types.map((ty) => ({ name: label(ty), value: s.txByDay.filter((x) => x.type === ty).reduce((a, x) => a + x.n, 0) })).sort((a, b) => b.value - a.value);
    return { txRows: rows, txTypes: types, mix: m };
  }, [s]);

  const tokenGrowth = useMemo(() => {
    if (!tl) return undefined;
    let run = 0;
    return tl.tokensByDay.map((d) => ({ day: d.day, names: d.names, total: (run += d.n) }));
  }, [tl]);
  const maxTok = Math.max(1, ...(s?.topTokens.map((x) => x.transfers) ?? []));
  const noDates = "Dates could not be read from Starknet. Trying again shortly.";

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(ellipse_at_top_left,oklch(0.42_0.2_275/0.55),transparent_55%),radial-gradient(ellipse_at_bottom_right,oklch(0.55_0.15_200/0.4),transparent_50%)] p-6 sm:p-10">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border bg-background/50 px-3 py-1 backdrop-blur">
            <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" /></span>
            Live on {network}
          </span>
          {tl?.latestBlock != null && <span className="rounded-full border bg-background/50 px-3 py-1 font-mono backdrop-blur">block {nf.format(tl.latestBlock)}</span>}
        </div>
        <h1 className="mt-5 max-w-3xl text-3xl font-bold leading-tight tracking-tight sm:text-5xl">One wallet for every Loop app, running on Starknet.</h1>
        <div className="mt-8 grid gap-6 sm:grid-cols-3">
          <Headline value={t?.wallets}>wallets created</Headline>
          <Headline value={t?.transfers}>token transfers on Starknet</Headline>
          <Headline value={t?.sponsoredTx}>gas-free transactions sponsored</Headline>
        </div>
      </section>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi icon={Wallet} label="Wallets" value={t?.wallets} tone={0} hint="Custodial Starknet accounts" />
        <Kpi icon={Rocket} label="Accounts deployed" value={t?.accountsDeployed} tone={1} hint="Deployed on first use" />
        <Kpi icon={ArrowLeftRight} label="Token transfers" value={t?.transfers} tone={2} hint="Indexed from chain events" />
        <Kpi icon={Zap} label="Sponsored transactions" value={t?.sponsoredTx} tone={3} hint="Users never hold gas" />
        <Kpi icon={Coins} label="Tokens" value={t?.tokens} tone={0} hint="ERC-20 from our factory" />
        <Kpi icon={Boxes} label="NFT collections" value={t?.collections} tone={1} hint="ERC-721 with royalties" />
        <Kpi icon={ImageIcon} label="NFTs minted" value={t?.nfts} tone={2} hint="Metadata stored on-chain" />
        <Kpi icon={Users} label="Token holders" value={t?.holders} tone={3} hint="Addresses holding tokens" />
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3" title="Wallet growth" subtitle="Wallets created through Loop">
          <Plot rows={growth} min={2} empty="Growth appears once wallets span more than a day.">{(d) => <GrowthChart data={d} />}</Plot>
        </Card>

        <Card className="lg:col-span-2" title="What people do" subtitle="Confirmed on-chain actions by type">
          <Plot rows={mix} empty="Activity will appear here.">{(d) => <MixChart data={d} />}</Plot>
        </Card>

        <Card className="lg:col-span-3" title="Token transfers on Starknet" subtitle="Per day, from the first token we deployed (dates from Starknet block times)">
          {datesFailed ? <Empty tall="h-64">{noDates}</Empty> : <Plot rows={tl?.transfersByDay} empty="Transfer history is still being indexed.">{(d) => <TransfersChart data={d} />}</Plot>}
        </Card>

        <Card className="lg:col-span-2" title="Tokens deployed" subtitle="Cumulative, by the day each went on-chain">
          {datesFailed ? <Empty tall="h-64">{noDates}</Empty> : <Plot rows={tokenGrowth} empty="No tokens yet.">{(d) => <TokensChart data={d} />}</Plot>}
        </Card>

        <Card className="lg:col-span-5" title="Actions through the wallet API" subtitle="Confirmed transactions per day, last 60 days">
          <Plot rows={txRows} tall="h-56" empty="No confirmed transactions in this period yet.">{(d) => <ActionsChart data={d} types={txTypes} />}</Plot>
        </Card>
      </div>

      {/* Tokens + live feed */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Most active tokens" subtitle="By number of transfers">
          {!s ? <Rows n={6} /> : s.topTokens.length === 0 ? <Empty>No tokens yet.</Empty> : (
            <ul className="space-y-3">
              {s.topTokens.map((tk) => (
                <li key={tk.address ?? tk.name}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="truncate font-medium">{tk.name} <span className="text-muted-foreground">{tk.symbol}</span></span>
                    <span className="shrink-0 text-xs text-muted-foreground">{nf.format(tk.transfers)} transfers · {nf.format(tk.holders)} holders</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full" style={{ width: `${Math.max(3, (tk.transfers / maxTok) * 100)}%`, background: `linear-gradient(90deg, ${C1}, ${C2})` }} /></div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Latest on-chain activity" subtitle="Newest token transfers, straight from Starknet">
          {!s ? <Rows n={6} /> : s.recent.length === 0 ? <Empty>Waiting for activity.</Empty> : (
            <ul className="divide-y text-sm">
              {s.recent.map((e, i) => (
                <li key={`${e.txHash}-${i}`} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate"><span className="font-medium">{fromBaseUnits(e.amount).replace(/(\.\d{3})\d+$/, "$1")} {e.symbol}</span> <span className="text-muted-foreground">to</span> <span className="font-mono text-xs">{short(e.to)}</span></p>
                    <p className="font-mono text-xs text-muted-foreground">block {nf.format(e.block)}</p>
                  </div>
                  <a className="shrink-0 text-xs text-primary underline" href={voyager("tx", e.txHash)} target="_blank" rel="noreferrer">Voyager ↗</a>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Why Starknet */}
      <section className="rounded-2xl border bg-card/60 p-6 backdrop-blur">
        <h2 className="text-lg font-semibold">Built on what makes Starknet different</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: KeyRound, t: "Account abstraction", d: "Every user wallet is a native Starknet account (SNIP-9), created without the user touching a key." },
            { icon: Fuel, t: "Gas-free for users", d: "A paymaster covers fees, so first-time users transact immediately. Accounts deploy on first use." },
            { icon: Coins, t: "Token factory", d: "ERC-20 tokens, distribution, returns and swaps run through a single factory contract." },
            { icon: ShieldCheck, t: "NFT factory", d: "ERC-721 collections with on-chain metadata, freezing and royalties (ERC-2981)." },
          ].map((f) => (
            <div key={f.t} className="rounded-xl border bg-background/40 p-4">
              <f.icon className="h-5 w-5" style={{ color: C2 }} />
              <p className="mt-3 font-medium">{f.t}</p>
              <p className="mt-1 text-xs text-muted-foreground">{f.d}</p>
            </div>
          ))}
        </div>
      </section>

      <p className="pb-6 text-center text-xs text-muted-foreground">
        Aggregate figures only, from Loop's apps and {network}.{" "}
        {!s ? "Loading the latest numbers…" : fresh ? `Updated ${new Date(s.asOf).toLocaleTimeString()} and refreshed every 30 seconds.` : `Showing the numbers from ${new Date(s.asOf).toLocaleString()} while the latest load…`}
      </p>
    </main>
  );
}

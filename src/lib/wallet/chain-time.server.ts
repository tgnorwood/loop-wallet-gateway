// Real dates for chain data. Starknet blocks carry a timestamp; we only store block numbers, so the
// dashboard asks the chain for the time of the few blocks it needs and remembers the answers (a block's
// time never changes).
import { rpcCall } from "./rpc.server";

/**
 * Sepolia block times read from the chain: one every 100,000 blocks, plus the first block of each token
 * moved in. A server instance starts with empty memory, and asking a free node for these on every page
 * load took longer than the page could wait. Used for charts only: anything that decides whether money
 * moved still asks the chain.
 */
const SEPOLIA_TIMES: [number, number][] = [
  [14_000_000, 1787619712], [14_083_674, 1787759791], [14_100_000, 1787787012], [14_200_000, 1787953747], [14_300_000, 1788120786],
  [14_400_000, 1788287653], [14_500_000, 1788454352], [14_600_000, 1788627510], [14_700_000, 1788794106], [14_800_000, 1788960779],
  [14_900_000, 1789127511], [15_000_000, 1789294188], [15_013_469, 1789316641], [15_013_581, 1789316828], [15_013_595, 1789316851],
  [15_013_839, 1789317258], [15_013_870, 1789317310], [15_013_905, 1789317368], [15_013_940, 1789317426], [15_051_842, 1789380605],
  [15_063_095, 1789399361], [15_100_000, 1789460879], [15_133_685, 1789517043], [15_139_454, 1789526658], [15_200_000, 1789630160],
  [15_300_000, 1789801155], [15_400_000, 1789971501], [15_500_000, 1790142888], [15_600_000, 1790312810], [15_700_000, 1790482545],
  [15_800_000, 1790653148], [15_900_000, 1790824533], [16_000_000, 1790996060], [16_100_000, 1791167488], [16_200_000, 1791339177],
  [16_300_000, 1791511186], [16_400_000, 1791682908], [16_500_000, 1791854141], [16_600_000, 1792024041], [16_700_000, 1792193170],
  [16_800_000, 1792363465], [16_900_000, 1792535385], [17_000_000, 1792707085], [17_100_000, 1792879243], [17_200_000, 1793051861],
  [17_300_000, 1793224677], [17_400_000, 1793397878], [17_500_000, 1793570581], [17_600_000, 1793744484], [17_700_000, 1793917454],
  [17_800_000, 1794090041], [17_900_000, 1794263093], [17_900_987, 1794264804], [18_000_000, 1794436069], [18_100_000, 1794607015],
  [18_200_000, 1794778628], [18_300_000, 1794950330], [18_400_000, 1795122343], [18_500_000, 1795294515], [18_600_000, 1795466856],
  [18_700_000, 1795639658], [18_800_000, 1795812107], [18_900_000, 1795984443], [19_000_000, 1796165361], [19_100_000, 1796336839],
  [19_200_000, 1796506026], [19_300_000, 1796677020], [19_400_000, 1796848082],
];

const known = new Map<number, number>();
const builtIn = new Map<number, number>(SEPOLIA_TIMES);

export async function blockTime(n: number): Promise<number | null> {
  const hit = known.get(n);
  if (hit !== undefined) return hit;
  try {
    const b = await rpcCall<{ timestamp: number }>("starknet_getBlockWithTxHashes", { block_id: { block_number: n } });
    known.set(n, b.timestamp);
    return b.timestamp;
  } catch { return null; }
}

/** Times for many blocks, a few at a time, stopping when the time budget is spent (the rest come next refresh). */
export async function blockTimes(blocks: number[], opts: { concurrency?: number; budgetMs?: number } = {}) {
  const started = Date.now();
  const budget = opts.budgetMs ?? 9_000;
  const todo = [...new Set(blocks)].filter((b) => !known.has(b));
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(opts.concurrency ?? 6, todo.length) }, async () => {
    while (next < todo.length && Date.now() - started < budget) { const b = todo[next++]!; await blockTime(b); }
  }));
  const out = new Map<number, number>();
  for (const b of blocks) { const t = known.get(b); if (t !== undefined) out.set(b, t); }
  return out;
}

export const dayOf = (unixSeconds: number) => new Date(unixSeconds * 1000).toISOString().slice(0, 10);

export type Head = { block: number; time: number };

/** The newest block and its time: the far end for estimating anything after the last known block. */
export async function headBlock(): Promise<Head | null> {
  try {
    const b = await rpcCall<{ block_number: number; timestamp: number }>("starknet_getBlockWithTxHashes", { block_id: "latest" });
    return { block: b.block_number, time: b.timestamp };
  } catch { return null; }
}

/** Time at `block`, interpolated between the two known anchor blocks around it. Pure, so it can be tested. */
export function interpolateTime(block: number, step: number, anchor: (b: number) => number | undefined, head?: Head) {
  const lo = Math.floor(block / step) * step;
  const past = !!head && lo + step > head.block; // the next anchor has not happened yet: use the head instead
  const hi = past ? head.block : lo + step;
  const tLo = anchor(lo);
  const tHi = past ? head.time : anchor(hi);
  if (tLo === undefined) return tHi;
  if (tHi === undefined || block === lo || hi <= lo) return tLo;
  return Math.round(tLo + ((tHi - tLo) * (Math.min(block, hi) - lo)) / (hi - lo));
}

/**
 * Approximate times for many blocks from ~one lookup per `step` blocks (block times are steady, so the error is hours, not days).
 * `chart` also uses the built-in times, and leaves a block out rather than placing it by one anchor alone.
 */
export async function estimateTimes(blocks: number[], step = 10_000, budgetMs = 15_000, opts: { head?: Head | undefined; chart?: boolean } = {}) {
  const { head, chart } = opts;
  const seeded = (b: number) => (chart ? builtIn.get(b) : undefined);
  const around = (b: number) => {
    const lo = Math.floor(b / step) * step;
    return head && lo + step > head.block ? [lo] : [lo, lo + step];
  };
  const anchors = [...new Set(blocks.filter((b) => seeded(b) === undefined).flatMap(around))];
  const times = await blockTimes(anchors.filter((a) => seeded(a) === undefined), { concurrency: 8, budgetMs });
  const at = (b: number) => seeded(b) ?? times.get(b);
  const out = new Map<number, number>();
  for (const b of blocks) {
    if (chart && seeded(b) === undefined && !around(b).every((a) => at(a) !== undefined)) continue;
    const t = seeded(b) ?? interpolateTime(b, step, at, head);
    if (t !== undefined) out.set(b, t);
  }
  return { times: out, complete: out.size === new Set(blocks).size };
}

// Number formats, colours and names shared by the dashboard and its charts.
export const nf = new Intl.NumberFormat("en-US");
export const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
// Own palette (vivid on the dark background; the app theme's chart tokens are tuned for light mode).
export const COLORS = ["oklch(0.7 0.19 285)", "oklch(0.78 0.13 200)", "oklch(0.76 0.17 160)", "oklch(0.83 0.16 82)", "oklch(0.72 0.2 350)"];
/**
 * What the wallet API does, in six groups that each keep one colour (checked to stay distinct on the dark cards).
 * Ten separate types had to share five colours, and their tooltip was too tall to be seen in full.
 */
export const ACTION_GROUPS = [
  { key: "distributed", label: "Tokens distributed", color: "#338ced", types: ["token.distribute"] },
  { key: "returns", label: "Returns", color: "#e76624", types: ["return"] },
  { key: "swaps", label: "Swaps", color: "#00a888", types: ["swap"] },
  { key: "transfers", label: "Transfers", color: "#d28e05", types: ["transfer"] },
  { key: "tokens", label: "Tokens created or minted", color: "#e24d8b", types: ["token.create", "token.mint"] },
  { key: "nfts", label: "NFTs and collections", color: "#0aac23", types: ["collection.create", "nft.mint", "nft.transfer", "nft.update", "nft.freeze"] },
  { key: "other", label: "Other", color: "#8a93a6", types: [] },
] as const;
export type ActionGroup = (typeof ACTION_GROUPS)[number];

const groupKey = (type: string) => ACTION_GROUPS.find((g) => (g.types as readonly string[]).includes(type))?.key ?? "other";

/** Daily rows and overall totals by group. Only groups that happened are returned, always in the same order. */
export function groupActions(txByDay: { day: string; type: string; n: number }[]) {
  const days = new Map<string, Record<string, number>>();
  const totals: Record<string, number> = {};
  for (const x of txByDay) {
    const k = groupKey(x.type);
    const row = days.get(x.day) ?? {};
    row[k] = (row[k] ?? 0) + x.n;
    days.set(x.day, row);
    totals[k] = (totals[k] ?? 0) + x.n;
  }
  const series = ACTION_GROUPS.filter((g) => totals[g.key]);
  const rows = [...days].sort((a, b) => a[0].localeCompare(b[0])).map(([day, counts]) => {
    const row: Record<string, string | number> = { day };
    for (const g of series) row[g.key] = counts[g.key] ?? 0;
    return row;
  });
  const mix = series.map((g) => ({ name: g.label, value: totals[g.key]!, color: g.color }));
  return { rows, series, mix };
}

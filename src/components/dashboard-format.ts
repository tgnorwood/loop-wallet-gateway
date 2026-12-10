// Number formats, colours and names shared by the dashboard and its charts.
export const nf = new Intl.NumberFormat("en-US");
export const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
// Own palette (vivid on the dark background; the app theme's chart tokens are tuned for light mode).
export const COLORS = ["oklch(0.7 0.19 285)", "oklch(0.78 0.13 200)", "oklch(0.76 0.17 160)", "oklch(0.83 0.16 82)", "oklch(0.72 0.2 350)"];
const TYPE_LABEL: Record<string, string> = {
  "token.create": "Token created", "token.mint": "Tokens minted", "token.distribute": "Tokens distributed", transfer: "Transfers", return: "Returns", swap: "Swaps",
  "collection.create": "Collection created", "nft.mint": "NFT minted", "nft.transfer": "NFT transfers", "nft.update": "NFT updates",
};
export const label = (t: string) => TYPE_LABEL[t] ?? t.replace(/[._]/g, " ");

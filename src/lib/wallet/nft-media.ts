// Pictures and details for NFTs. Apps supply these addresses, so only ones a browser can safely open are used.

const IPFS_GATEWAY = "https://ipfs.io/ipfs/";

function web(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  if (/^ipfs:\/\//i.test(v)) return IPFS_GATEWAY + v.slice(7).replace(/^ipfs\//i, "");
  return /^https:\/\//i.test(v) ? v : null;
}
/** A picture: on the web, on IPFS, or written into the address itself. */
export const imageUrl = (raw: unknown) => web(raw) ?? (typeof raw === "string" && /^data:image\//i.test(raw.trim()) ? raw.trim() : null);
/** An NFT's description file. */
export const metadataUrl = (raw: unknown) => web(raw) ?? (typeof raw === "string" && /^data:application\/json/i.test(raw.trim()) ? raw.trim() : null);

/** The picture listed with the NFT itself, when the app that made it supplied one. */
export function imageFromMedia(media: unknown): string | null {
  if (!Array.isArray(media)) return null;
  for (const m of media as { uri?: unknown; mimeType?: unknown; role?: unknown }[]) {
    const picture = typeof m?.mimeType === "string" ? m.mimeType.startsWith("image/") : ["image", "cover", "artwork"].includes(String(m?.role));
    const url = picture ? imageUrl(m.uri) : null;
    if (url) return url;
  }
  return null;
}

/**
 * The number printed on the owner's copy, and how many there are. It is not the token ID: a PressChain
 * pressing's master record takes token 1, so copy 1 is token 2.
 */
export function editionOf(attributes: unknown): { copy: string | null; of: string | null } {
  const list = (Array.isArray(attributes) ? attributes : []) as { key?: unknown; trait_type?: unknown; value?: unknown }[];
  const number = (name: string) => {
    const found = list.find((a) => String(a?.key ?? a?.trait_type).toLowerCase() === name);
    const v = String(found?.value ?? "").trim();
    return /^\d{1,9}$/.test(v) ? v : null;
  };
  const copy = number("copy number");
  return { copy, of: copy ? number("edition size") : null };
}

export type NftDetails = { name: string | null; image: string | null; link: string | null; copy: string | null; of: string | null };

/** The usual NFT metadata file: name, image and a page about it. */
export function readMetadata(json: unknown): NftDetails {
  const m = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
  const link = typeof m["external_url"] === "string" && /^https:\/\//i.test(m["external_url"]) ? m["external_url"] : null;
  return { name: typeof m["name"] === "string" && m["name"].trim() ? m["name"].slice(0, 200) : null, image: imageUrl(m["image"] ?? m["image_url"]), link, ...editionOf(m["attributes"]) };
}

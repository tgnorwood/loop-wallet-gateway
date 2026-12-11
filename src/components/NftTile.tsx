import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ImageOff } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { metadataUrl, readMetadata } from "@/lib/wallet/nft-media";

export type OwnedNft = { id: string; tokenId: string; collection: string; address: string | null; tokenUri: string | null; image: string | null; copy: string | null; of: string | null };

/** Name, picture and link, read from the NFT's own description file by the browser. */
function useDetails(n: OwnedNft) {
  const url = metadataUrl(n.tokenUri);
  const q = useQuery({
    queryKey: ["nft-metadata", url],
    enabled: !!url,
    staleTime: 10 * 60_000,
    retry: 1,
    queryFn: async () => {
      const res = await fetch(url!, { referrerPolicy: "no-referrer", signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error("metadata unavailable");
      return readMetadata(await res.json());
    },
  });
  return { details: q.data, loading: !!url && q.isPending };
}

function Picture({ src, alt, loading }: { src: string | null; alt: string; loading: boolean }) {
  const [state, setState] = useState<"loading" | "shown" | "failed">("loading");
  const img = useRef<HTMLImageElement>(null);
  // A picture already in the browser's cache can finish before React is listening.
  useEffect(() => { setState(img.current?.complete && img.current.naturalWidth > 0 ? "shown" : "loading"); }, [src]);
  const missing = state === "failed" || (!src && !loading);
  return (
    <div className="relative aspect-square overflow-hidden rounded-lg border bg-muted">
      {missing ? (
        <div className="grid h-full place-items-center text-muted-foreground"><ImageOff className="h-6 w-6" aria-label="No picture" /></div>
      ) : (
        <>
          {state !== "shown" && <Skeleton className="absolute inset-0 rounded-none" />}
          {src && <img ref={img} src={src} alt={alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" onLoad={() => setState("shown")} onError={() => setState("failed")} className="h-full w-full object-cover" />}
        </>
      )}
    </div>
  );
}

/** One NFT. `links` adds the pages about it, for the full list. */
export function NftTile({ nft, links = false }: { nft: OwnedNft; links?: boolean }) {
  const { details, loading } = useDetails(nft);
  const { copy, of } = nft.copy ? nft : (details ?? nft);
  // A copy's name often ends in its number, which the line underneath already says.
  const full = details?.name ?? (nft.collection || "NFT");
  const name = copy && full.endsWith(` #${copy}`) ? full.slice(0, -(copy.length + 2)) : full;
  const number = copy ? `Copy #${copy}${of ? ` of ${of}` : ""}` : `Token ID ${nft.tokenId}`;
  return (
    <div className="min-w-0 text-left">
      <Picture src={nft.image ?? details?.image ?? null} alt={name} loading={loading} />
      <p className="mt-2 line-clamp-2 break-words text-sm" title={name}>{name}</p>
      <p className="truncate text-xs text-muted-foreground">{number}{links && nft.collection && nft.collection !== name ? ` · ${nft.collection}` : ""}</p>
      {links && (
        <p className="mt-1 flex flex-wrap gap-x-3 text-xs">
          {details?.link && <a className="text-primary underline-offset-2 hover:underline" href={details.link} target="_blank" rel="noreferrer noopener">Details ↗</a>}
          {nft.address && <a className="text-muted-foreground underline-offset-2 hover:underline" href={`https://sepolia.voyager.online/contract/${encodeURIComponent(nft.address)}`} target="_blank" rel="noreferrer noopener">Voyager ↗</a>}
        </p>
      )}
    </div>
  );
}

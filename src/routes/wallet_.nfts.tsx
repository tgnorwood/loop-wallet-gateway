import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AppHeader } from "@/components/AppHeader";
import { NftTile } from "@/components/NftTile";
import { SignInCard } from "@/components/SignInCard";
import { VerifyEmail } from "@/components/VerifyEmail";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/use-auth";
import { getPortal } from "@/lib/wallet/portal.functions";
import { loopPreviewMeta } from "@/lib/branding";

export const Route = createFileRoute("/wallet_/nfts")({
  head: () => ({
    meta: [
      ...loopPreviewMeta,
      { title: "Your NFTs — Loop Wallet Hub" },
      { name: "description", content: "Every NFT held by your Loop wallet." },
      { property: "og:title", content: "Your NFTs — Loop Wallet Hub" },
      { property: "og:description", content: "Every NFT held by your Loop wallet." },
    ],
  }),
  component: NftsPage,
});

function NftsPage() {
  const { user, loading } = useAuth();
  return (
    <div className="min-h-screen">
      <AppHeader />
      {loading ? null : user ? <AllNfts /> : <main className="mx-auto max-w-md px-4 py-16"><SignInCard /></main>}
    </div>
  );
}

const grid = "grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4";

function AllNfts() {
  const fetchPortal = useServerFn(getPortal);
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ["portal"], queryFn: () => fetchPortal() });

  if (data?.needsVerification) return <VerifyEmail email={data.email} onVerified={() => void qc.invalidateQueries({ queryKey: ["portal"] })} />;
  const nfts = data && !data.needsVerification ? data.nfts : undefined;

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <div>
        <Link to="/wallet" className="text-sm text-muted-foreground hover:text-foreground">← Back to wallet</Link>
        <h1 className="mt-2 text-2xl font-bold">Your NFTs{nfts ? ` (${nfts.length})` : ""}</h1>
      </div>
      {isLoading ? (
        <div className={grid}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="aspect-square rounded-lg" />)}</div>
      ) : error || !nfts ? (
        <p className="text-destructive">Couldn't load your NFTs: {String((error as Error | null)?.message ?? "please try again")}</p>
      ) : nfts.length === 0 ? (
        <p className="text-sm text-muted-foreground">No NFTs yet.</p>
      ) : (
        <div className={grid}>{nfts.map((n) => <NftTile key={n.id} nft={n} links />)}</div>
      )}
    </main>
  );
}

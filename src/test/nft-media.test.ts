import { describe, expect, it } from "vitest";
import { editionOf, imageFromMedia, imageUrl, metadataUrl, readMetadata } from "@/lib/wallet/nft-media";

describe("NFT pictures from addresses apps supply", () => {
  it("opens web, IPFS and inline addresses", () => {
    expect(imageUrl("https://example.com/a.png")).toBe("https://example.com/a.png");
    expect(imageUrl("ipfs://ipfs/Qm123/a.png")).toBe("https://ipfs.io/ipfs/Qm123/a.png");
    expect(imageUrl("data:image/png;base64,AAAA")).toBe("data:image/png;base64,AAAA");
    expect(metadataUrl("data:application/json,%7B%7D")).toBe("data:application/json,%7B%7D");
  });
  it("refuses anything else", () => {
    for (const bad of ["javascript:alert(1)", "http://example.com/a.png", "data:text/html,<script>", "/relative.png", 42, null]) {
      expect(imageUrl(bad)).toBeNull();
      expect(metadataUrl(bad)).toBeNull();
    }
  });
  it("prefers the picture listed with the NFT", () => {
    expect(imageFromMedia([{ uri: "https://x/track.mp3", mimeType: "audio/mpeg" }, { uri: "https://x/cover.jpg", mimeType: "image/jpeg" }])).toBe("https://x/cover.jpg");
    expect(imageFromMedia([{ uri: "https://x/cover.jpg", role: "cover" }])).toBe("https://x/cover.jpg");
    expect(imageFromMedia([])).toBeNull();
  });
  it("reads a metadata file, leaving out unsafe links", () => {
    expect(readMetadata({ name: "Test Pressing", image: "https://x/i.png", external_url: "https://x/p" })).toEqual({ name: "Test Pressing", image: "https://x/i.png", link: "https://x/p", copy: null, of: null });
    const empty = { name: null, image: null, link: null, copy: null, of: null };
    expect(readMetadata({ external_url: "javascript:alert(1)" })).toEqual(empty);
    expect(readMetadata("nonsense")).toEqual(empty);
  });
  it("shows the copy number the owner minted, not the token ID", () => {
    const stored = [{ key: "Edition Size", value: "500" }, { key: "Copy Number", value: "1" }];
    expect(editionOf(stored)).toEqual({ copy: "1", of: "500" });
    expect(editionOf([{ trait_type: "Copy Number", value: 7 }])).toEqual({ copy: "7", of: null });
    // A master record has an edition size but is not one of the copies.
    expect(editionOf([{ key: "Edition Size", value: "500" }])).toEqual({ copy: null, of: null });
    expect(editionOf("nonsense")).toEqual({ copy: null, of: null });
  });
});

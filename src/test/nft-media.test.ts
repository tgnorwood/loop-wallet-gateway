import { describe, expect, it } from "vitest";
import { imageFromMedia, imageUrl, metadataUrl, readMetadata } from "@/lib/wallet/nft-media";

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
    expect(readMetadata({ name: "Test Pressing", image: "https://x/i.png", external_url: "https://x/p" })).toEqual({ name: "Test Pressing", image: "https://x/i.png", link: "https://x/p" });
    expect(readMetadata({ external_url: "javascript:alert(1)" })).toEqual({ name: null, image: null, link: null });
    expect(readMetadata("nonsense")).toEqual({ name: null, image: null, link: null });
  });
});

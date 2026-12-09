import { describe, expect, it } from "vitest";
import { background, keepAlive } from "@/lib/wallet/background.server";

describe("work that outlives the caller", () => {
  it("hands the platform the same work, including from deep inside async code", async () => {
    const held: Promise<unknown>[] = [];
    const result = await background.run((p) => held.push(p), async () => {
      await new Promise((r) => setTimeout(r, 1));
      return keepAlive(Promise.resolve("sent"));
    });
    expect(result).toBe("sent");
    expect(held.length).toBe(1);
  });
  it("still returns the result where there is no platform hook", async () => expect(await keepAlive(Promise.resolve(1))).toBe(1));
  it("passes failures back to the caller without crashing the background copy", async () => {
    const held: Promise<unknown>[] = [];
    await expect(background.run((p) => held.push(p), () => keepAlive(Promise.reject(new Error("x"))))).rejects.toThrow("x");
    await expect(held[0]).resolves.toBeUndefined();
  });
});

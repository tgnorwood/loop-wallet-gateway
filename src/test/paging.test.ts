import { describe, expect, it } from "vitest";
import { allRows, PAGE } from "@/lib/wallet/paging";

const source = (n: number) => async (from: number, to: number) => ({ data: Array.from({ length: n }, (_, i) => i).slice(from, to + 1), error: null });

describe("reading every row past the 1,000-row cap", () => {
  it("gets all of them", async () => {
    const rows = await allRows(source(2856));
    expect(rows.length).toBe(2856);
    expect(rows.at(-1)).toBe(2855); // the newest, which the old single query lost
  });
  it("stops cleanly on an exact multiple", async () => expect((await allRows(source(PAGE * 2))).length).toBe(PAGE * 2));
  it("handles nothing", async () => expect(await allRows(source(0))).toEqual([]));
  it("fails loudly instead of returning part of the data", async () => {
    await expect(allRows(async () => ({ data: null, error: new Error("timeout") }))).rejects.toThrow();
  });
});

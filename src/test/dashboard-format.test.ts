import { describe, expect, it } from "vitest";
import { ACTION_GROUPS, groupActions } from "@/components/dashboard-format";

const day = "2026-12-10";
const sample = [
  { day, type: "token.distribute", n: 233 }, { day, type: "return", n: 25 }, { day, type: "swap", n: 7 },
  { day, type: "nft.mint", n: 3 }, { day, type: "collection.create", n: 3 }, { day: "2026-12-09", type: "token.create", n: 12 },
];

describe("grouping wallet actions for the charts", () => {
  it("loses nothing: the bars add up to what happened", () => {
    const { rows } = groupActions(sample);
    const last = rows.find((r) => r["day"] === day)!;
    expect(Object.entries(last).reduce((a, [k, v]) => (k === "day" ? a : a + Number(v)), 0)).toBe(271);
    expect(last["returns"]).toBe(25);
    expect(last["nfts"]).toBe(6);
  });
  it("gives every group shown its own colour", () => {
    expect(new Set(ACTION_GROUPS.map((g) => g.color)).size).toBe(ACTION_GROUPS.length);
    expect(groupActions(sample).series.map((g) => g.key)).toEqual(["distributed", "returns", "swaps", "tokens", "nfts"]);
  });
  it("keeps an unrecognised type visible as Other", () => {
    expect(groupActions([{ day, type: "something.new", n: 2 }]).mix).toEqual([{ name: "Other", value: 2, color: "#8a93a6" }]);
  });
});

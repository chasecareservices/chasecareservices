import { describe, expect, it } from "vitest";
import { moveInList } from "./reorder";

const rows = [
  { id: "ama", sort_order: 10, group: "board" },
  { id: "founder", sort_order: 20, group: "board" },
  { id: "kofi", sort_order: 30, group: "board" },
  { id: "esi", sort_order: 10, group: "team" },
];

describe("moving items in a list", () => {
  it("moves an item up within its own group", () => {
    expect(moveInList(rows, "founder", "up")).toEqual([
      { id: "founder", sort_order: 10 },
      { id: "ama", sort_order: 20 },
    ]);
  });

  it("can't move past the top or bottom of the group", () => {
    expect(moveInList(rows, "ama", "up")).toEqual([]);
    expect(moveInList(rows, "kofi", "down")).toEqual([]);
    expect(moveInList(rows, "esi", "up")).toEqual([]);
  });

  it("tidies up ties and gaps", () => {
    const messy = [
      { id: "a", sort_order: 0, group: "" },
      { id: "b", sort_order: 0, group: "" },
      { id: "c", sort_order: null, group: "" },
    ];
    const result = moveInList(messy, "c", "up");
    expect(result.find((r) => r.id === "c")?.sort_order).toBeLessThan(result.find((r) => r.id === "b")?.sort_order ?? 0);
  });
});

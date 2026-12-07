import { describe, expect, it } from "vitest";
import { formatOptions, normaliseOptions, parseOptions, unitPrice } from "./options";

const TEXT = "Card type: Caregiver ID, Student ID, Staff ID +10\nLanyard: None, Purple +15.50\nName to print on the card: [text]\nnot an option\nEmpty:";

describe("product options", () => {
  it("reads the dashboard text", () => {
    expect(parseOptions(TEXT)).toEqual([
      { name: "Card type", type: "choice", choices: [{ label: "Caregiver ID", extra: 0 }, { label: "Student ID", extra: 0 }, { label: "Staff ID", extra: 10 }] },
      { name: "Lanyard", type: "choice", choices: [{ label: "None", extra: 0 }, { label: "Purple", extra: 15.5 }] },
      { name: "Name to print on the card", type: "text" },
    ]);
  });
  it("round-trips through the dashboard", () => {
    expect(parseOptions(formatOptions(parseOptions(TEXT)))).toEqual(parseOptions(TEXT));
    expect(formatOptions(parseOptions(TEXT))).toContain("Staff ID +10");
  });
  it("accepts older plain lists and ignores junk", () => {
    expect(normaliseOptions(["S", "M"])).toEqual([{ name: "Option", type: "choice", choices: [{ label: "S", extra: 0 }, { label: "M", extra: 0 }] }]);
    expect(normaliseOptions(null)).toEqual([]);
    expect(normaliseOptions([{ name: "X", choices: [{ label: "A", extra: -5 }, 7] }, "junk-mixed"])).toEqual([{ name: "X", type: "choice", choices: [{ label: "A", extra: 0 }] }]);
  });
  it("works out the price of one item", () => {
    const o = parseOptions(TEXT);
    expect(unitPrice(50, o, { "Card type": "Staff ID", Lanyard: "Purple" })).toBe(75.5);
    expect(unitPrice(50, o, {})).toBe(50);
    expect(unitPrice(null, o, { "Card type": "Staff ID" })).toBeNull();
  });
});

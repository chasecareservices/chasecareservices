import { describe, expect, it } from "vitest";
import { chosenDates, datesInRange, parseDates, weekday } from "./visit-dates";

describe("visit dates", () => {
  it("knows the weekday", () => {
    expect(weekday("2026-11-30")).toBe(1); // Monday
    expect(weekday("2026-12-06")).toBe(7); // Sunday
  });
  it("finds the ticked weekdays in a range", () => {
    expect(datesInRange("2026-12-01", "2026-12-14", [2, 4])).toEqual(["2026-12-01", "2026-12-03", "2026-12-08", "2026-12-10"]);
    expect(datesInRange("2026-12-10", "2026-12-01", [2])).toEqual([]);
  });
  it("adds and removes single dates", () => {
    expect(chosenDates("2026-12-01", "2026-12-14", [2, 4], ["2026-12-12"], ["2026-12-08"])).toEqual(["2026-12-01", "2026-12-03", "2026-12-10", "2026-12-12"]);
    expect(chosenDates("2026-12-01", "2026-12-01", [], ["2026-12-05", "2026-12-02"], [])).toEqual(["2026-12-02", "2026-12-05"]);
  });
  it("checks dates sent by the form", () => {
    expect(parseDates("2026-12-03,2026-12-01,2026-12-01", "2026-11-28")).toEqual({ dates: ["2026-12-01", "2026-12-03"] });
    expect(parseDates("", "2026-11-28")).toHaveProperty("error");
    expect(parseDates("2026-11-20", "2026-11-28")).toHaveProperty("error");
    expect(parseDates("2026-02-30", "2026-01-01")).toHaveProperty("error");
    expect(parseDates("2026-12-01,2027-06-01", "2026-11-28")).toHaveProperty("error");
  });
});

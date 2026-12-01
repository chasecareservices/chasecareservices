import { describe, expect, it } from "vitest";
import { applyHref, closingLabel } from "./jobs";

describe("closingLabel", () => {
  it("says open until filled without a closing date", () => {
    expect(closingLabel(null, "2026-12-01")).toBe("Open until filled");
  });
  it("flags the last day", () => {
    expect(closingLabel("2026-12-01", "2026-12-01")).toBe("Last day to apply: today");
  });
  it("gives the closing date in words", () => {
    expect(closingLabel("2026-12-12", "2026-12-01")).toBe("Apply by Sat 12 December 2026");
  });
});

describe("applyHref", () => {
  it("links to the application form with the job", () => {
    expect(applyHref({ id: "abc" })).toBe("/register/worker?job=abc");
  });
});

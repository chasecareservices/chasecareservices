import { describe, expect, it } from "vitest";
import { LINK_TOKEN, assessmentLinkUrl, linkExpiry, linkMessage } from "./assessment-link";

describe("assessment links", () => {
  it("builds the link", () => {
    expect(assessmentLinkUrl("https://chasecareservices.org/", "a".repeat(32))).toBe(`https://chasecareservices.org/assess/${"a".repeat(32)}`);
  });
  it("only accepts long codes", () => {
    expect(LINK_TOKEN.test("short")).toBe(false);
    expect(LINK_TOKEN.test("A1_-".repeat(8))).toBe(true);
    expect(LINK_TOKEN.test("../".repeat(12))).toBe(false);
  });
  it("expires a week after the visit, never sooner than a week from now", () => {
    const now = new Date("2026-12-10T10:00:00Z");
    expect(linkExpiry("2026-12-20T09:00:00Z", now)).toBe("2026-12-27T09:00:00.000Z");
    expect(linkExpiry("2026-12-01T09:00:00Z", now)).toBe("2026-12-17T10:00:00.000Z");
    expect(linkExpiry(null, now)).toBe("2026-12-17T10:00:00.000Z");
  });
  it("writes a message with the name and the link", () => {
    const m = linkMessage({ personName: "Akosua Boateng", visitAt: null, url: "https://x/assess/abc" });
    expect(m).toContain("for Akosua Boateng.");
    expect(m).toContain("https://x/assess/abc");
  });
});

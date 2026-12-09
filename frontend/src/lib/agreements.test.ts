import { describe, expect, it } from "vitest";
import { fillAgreement, longDate, unfilled } from "./agreements";

describe("fillAgreement", () => {
  it("fills known placeholders and leaves unknown or empty ones visible", () => {
    const body = "Between {{organisation}} and {{ family_name }} for {{client_name}}. Fees: {{fees}}. {{mystery}}";
    const out = fillAgreement(body, { organisation: "Chase Care Services", family_name: "Kwame Boateng", client_name: "Esi", fees: "  " });
    expect(out).toBe("Between Chase Care Services and Kwame Boateng for Esi. Fees: {{fees}}. {{mystery}}");
    expect(unfilled(out)).toEqual(["fees", "mystery"]);
  });
  it("formats dates in words", () => {
    expect(longDate("2026-12-14")).toBe("14 December 2026");
  });
});

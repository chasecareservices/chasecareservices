import { describe, expect, it } from "vitest";
import { analyticsPath, analyticsUrl, isMeasurementId } from "./analytics";

describe("visitor statistics", () => {
  it("counts public pages", () => {
    expect(analyticsPath("/")).toBe("/");
    expect(analyticsPath("/academy/first-aid/register")).toBe(
      "/academy/first-aid/register",
    );
    expect(analyticsPath("/administration-tips")).toBe("/administration-tips");
  });

  it("never counts signed-in areas", () => {
    for (const p of [
      "/admin",
      "/admin/care-clients/123",
      "/portal",
      "/family/reports",
      "/learn/x",
      "/api/cron",
      "/assess/AbCdEfGhIjKlMnOpQrStUvWxYz012345",
    ])
      expect(analyticsPath(p)).toBeNull();
  });

  it("hides private tokens in the address", () => {
    expect(analyticsPath("/events/cancel/0b5e1c2a-aaaa")).toBe(
      "/events/cancel/[token]",
    );
    expect(analyticsPath("/newsletter/unsubscribe/abc")).toBe(
      "/newsletter/unsubscribe/[token]",
    );
    expect(analyticsPath("/newsletter/confirm/abc")).toBe(
      "/newsletter/confirm/[token]",
    );
  });

  it("drops the query string and fragment", () => {
    expect(
      analyticsUrl("https://chasecareservices.org/contact?email=a@b.com#x"),
    ).toBe("https://chasecareservices.org/contact");
    expect(
      analyticsUrl("https://chasecareservices.org/admin/enquiries?id=1"),
    ).toBeNull();
    expect(analyticsUrl("not a url")).toBeNull();
  });

  it("accepts only real measurement IDs", () => {
    expect(isMeasurementId("G-ABC123XYZ9")).toBe(true);
    expect(isMeasurementId("UA-1234")).toBe(false);
    expect(isMeasurementId(undefined)).toBe(false);
  });
});

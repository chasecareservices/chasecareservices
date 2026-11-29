import { describe, expect, it } from "vitest";
import { jsonLdString, organisationJsonLd } from "./structured-data";

describe("structured data", () => {
  it("names the organisation and its logo", () => {
    const d = organisationJsonLd({ site: "https://chasecareservices.org/", name: "Chase Care Services", phone: "+233 20 000 0000", sameAs: ["https://facebook.com/x", "javascript:alert(1)"] });
    const [org, web] = d["@graph"] as Record<string, unknown>[];
    expect(org.name).toBe("Chase Care Services");
    expect((org.logo as { url: string }).url).toBe("https://chasecareservices.org/logo-512.png");
    expect(org.sameAs).toEqual(["https://facebook.com/x"]);
    expect(web.url).toBe("https://chasecareservices.org/");
  });
  it("escapes markup", () => {
    expect(jsonLdString({ a: "</script>" })).not.toContain("</script>");
  });
});

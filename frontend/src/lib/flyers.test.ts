import { describe, expect, it } from "vitest";
import { cleanLinkPath, cleanPoints, popupAllowedOn, shareLinks, slugify } from "./flyers";
import { flyerEmail } from "./newsletter";

describe("flyers", () => {
  it("makes web addresses", () => {
    expect(slugify("Nanny & Childcare!")).toBe("nanny-and-childcare");
    expect(slugify("  Élan Care  ")).toBe("elan-care");
  });

  it("only links to pages on the website", () => {
    expect(cleanLinkPath("/care-services/home-care")).toBe("/care-services/home-care");
    expect(cleanLinkPath("academy#courses")).toBe("/academy#courses");
    expect(cleanLinkPath("https://chasecareservices.org/contact?x=1")).toBe("/contact?x=1");
    expect(cleanLinkPath("//evil.example")).toBeNull();
    expect(cleanLinkPath("/a b")).toBeNull();
  });

  it("tidies bullet points", () => {
    expect(cleanPoints("• Personal care\n\n- Companionship\n1\n2\n3\n4")).toEqual(["Personal care", "Companionship", "1", "2", "3"]);
  });

  it("makes share links", () => {
    const s = shareLinks("https://example.org", { slug: "home-care", headline: "Home Care", subheading: "At home." });
    expect(s.url).toBe("https://example.org/flyers/home-care");
    expect(decodeURIComponent(s.whatsapp)).toContain("Home Care – At home.\nhttps://example.org/flyers/home-care");
    expect(s.facebook).toContain(encodeURIComponent(s.url));
  });

  it("keeps pop-ups off the apps and forms", () => {
    expect(popupAllowedOn("/", "home")).toBe(true);
    expect(popupAllowedOn("/about", "home")).toBe(false);
    expect(popupAllowedOn("/about", "all")).toBe(true);
    expect(popupAllowedOn("/admin", "all")).toBe(false);
    expect(popupAllowedOn("/jobs/carer/apply", "all")).toBe(false);
    expect(popupAllowedOn("/register/client", "all")).toBe(false);
  });

  it("emails a flyer with an unsubscribe link only to subscribers", () => {
    const f = { headline: "Home Care", subheading: "At home.", points: ["Personal care"], imageUrl: "https://e.org/i.png", pageUrl: "https://e.org/flyers/home-care", callToAction: "Call us", phone: "+233 1" };
    const toSub = flyerEmail(f, { unsubscribeUrl: "https://e.org/u/t" });
    expect(toSub.headers?.["List-Unsubscribe"]).toBe("<https://e.org/u/t>");
    const toOne = flyerEmail(f, { note: "Hello Ama, <b>as promised</b>", senderName: "Abena" });
    expect(toOne.html).toContain("Hello Ama, &lt;b&gt;as promised&lt;/b&gt;");
    expect(toOne.html).not.toContain("Unsubscribe");
    expect(toOne.text).toContain("Call us: +233 1");
  });
});

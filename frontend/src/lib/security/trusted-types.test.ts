import { afterEach, describe, expect, it, vi } from "vitest";
import { SCRIPT_HOSTS, TRUSTED_TYPES_BOOT_SCRIPT, installTrustedTypes } from "./trusted-types";

type Policy = { createHTML: (s: string) => string; createScript: (s: string) => null; createScriptURL: (s: string) => string | null };

function fakeBrowser() {
  let policy: Policy | null = null;
  vi.stubGlobal("location", new URL("https://chasecareservices.org/about"));
  vi.stubGlobal("window", { trustedTypes: { get defaultPolicy() { return policy; }, createPolicy: (_: string, p: Policy) => (policy = p) } });
  vi.spyOn(console, "warn").mockImplementation(() => {});
  return () => policy!;
}

afterEach(() => vi.unstubAllGlobals());

describe("trusted types default policy", () => {
  it("allows our own and Google's script addresses only, and never page-built script text", () => {
    const policy = fakeBrowser();
    installTrustedTypes(SCRIPT_HOSTS);
    const p = policy();
    expect(p.createScriptURL("/_next/static/chunks/a.js")).toBe("/_next/static/chunks/a.js");
    expect(p.createScriptURL("https://www.googletagmanager.com/gtag/js?id=G-1")).not.toBeNull();
    expect(p.createScriptURL("https://translate.googleapis.com/x.js")).not.toBeNull();
    expect(p.createScriptURL("https://evil.example/x.js")).toBeNull();
    expect(p.createScriptURL("https://notgoogle.com/x.js")).toBeNull();
    expect(p.createScriptURL("http://www.google.com/x.js")).toBeNull();
    expect(p.createScript("alert(1)")).toBeNull();
    expect(p.createHTML("<b>hi</b>")).toBe("<b>hi</b>");
  });
  it("is safe to install twice", () => {
    const policy = fakeBrowser();
    installTrustedTypes(SCRIPT_HOSTS);
    const first = policy();
    installTrustedTypes(SCRIPT_HOSTS);
    expect(policy()).toBe(first);
  });
  it("is sent to the browser as a self-contained script", () => {
    expect(TRUSTED_TYPES_BOOT_SCRIPT).toContain("createPolicy");
    expect(TRUSTED_TYPES_BOOT_SCRIPT).toContain('"gstatic.com"');
  });
});

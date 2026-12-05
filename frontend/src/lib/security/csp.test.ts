import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, makeNonce } from "./csp";

describe("content security policy", () => {
  it("uses a fresh nonce with strict-dynamic and no unsafe-inline", () => {
    const a = makeNonce();
    expect(a).not.toBe(makeNonce());
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    const csp = contentSecurityPolicy(a);
    expect(csp).toContain(`script-src 'self' 'nonce-${a}' 'strict-dynamic'`);
    expect(csp).not.toContain("unsafe-inline");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("require-trusted-types-for 'script'");
  });
  it("allows eval only in development and same-site framing only when asked", () => {
    expect(contentSecurityPolicy("n", { dev: true })).toContain("'unsafe-eval'");
    expect(contentSecurityPolicy("n", { framable: true })).toContain("frame-ancestors 'self'");
  });
});

/**
 * Trusted Types: with `require-trusted-types-for 'script'` in the policy, the browser sends every
 * risky DOM write (innerHTML, script.src, script.text…) through this "default" policy first.
 *  - HTML is let through: scripts inside it can't run anyway (they would need the page's nonce).
 *  - Script addresses must be this site or one of the services we use; anything else is refused.
 *  - Script text built in the browser (script.text = "…") is always refused.
 * Installed twice, whichever comes first: an inline script at the top of every page (root layout)
 * and src/instrumentation-client.ts, which Next.js runs before React starts.
 */
export const SCRIPT_HOSTS = [
  "googletagmanager.com",
  "google-analytics.com",
  "google.com",
  "googleapis.com",
  "gstatic.com",
];

/** Self-contained (it is also sent to the browser as text), so it uses nothing from outside. */
export function installTrustedTypes(hosts: string[]): void {
  try {
    const tt = (window as unknown as { trustedTypes?: { createPolicy: (n: string, p: object) => unknown; defaultPolicy: unknown } }).trustedTypes;
    if (!tt || !tt.createPolicy || tt.defaultPolicy) return;
    tt.createPolicy("default", {
      createHTML: (s: string) => s,
      createScript: () => {
        console.warn("Blocked a script built in the page (Trusted Types).");
        return null;
      },
      createScriptURL: (s: string) => {
        try {
          const u = new URL(s, location.href);
          if (u.origin === location.origin) return s;
          if (u.protocol === "https:" && hosts.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`))) return s;
        } catch {}
        console.warn(`Blocked a script from ${s} (Trusted Types).`);
        return null;
      },
    });
  } catch {}
}

export const TRUSTED_TYPES_BOOT_SCRIPT = `(${installTrustedTypes.toString()})(${JSON.stringify(SCRIPT_HOSTS)});`;

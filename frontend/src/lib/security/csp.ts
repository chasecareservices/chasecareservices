/**
 * The site's Content Security Policy, sent with every page by the middleware.
 *
 * Scripts only run when they carry this visit's one-time code (nonce). Next.js adds the code to
 * its own scripts automatically; our inline script in the root layout reads it from the
 * `x-nonce` request header. 'strict-dynamic' lets a trusted script load the scripts it needs
 * (Vercel Analytics, Google Analytics after consent, Google Translate when a language is picked),
 * so no list of outside sites is needed, and an injected <script> without the code never runs.
 */
export const NONCE_HEADER = "x-nonce";

export function makeNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

export function contentSecurityPolicy(nonce: string, { dev = false, framable = false } = {}): string {
  return [
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    // The portal apps' service worker. Needed on its own line: with 'strict-dynamic', 'self' in
    // script-src no longer covers workers.
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    `frame-ancestors ${framable ? "'self'" : "'none'"}`,
    "form-action 'self'",
    // Risky DOM writes must go through the "default" policy in trusted-types.ts. Left off while
    // developing, because Next.js's development tools don't support it.
    ...(dev ? [] : ["require-trusted-types-for 'script'"]),
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

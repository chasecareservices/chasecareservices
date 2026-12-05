import type { NextConfig } from "next";

// Allow next/image to load files from the Supabase storage bucket.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const storageHost = supabaseUrl ? new URL(supabaseUrl) : null;

/**
 * Where scripts may come from. Anything else (for example a script an attacker manages to slip
 * onto a page from their own site) is refused by the browser.
 *  - 'self': the site's own files, including Vercel Web Analytics (/_vercel/insights).
 *  - Google Analytics (only after the visitor allows analytics cookies).
 *  - Google Translate (only when the visitor picks another language).
 * 'unsafe-inline' stays because Next.js puts small inline scripts on every page; removing it would
 * need a per-request nonce, which stops pages being cached and makes the whole site slower.
 */
const SCRIPT_SRC = [
  "'self'",
  "'unsafe-inline'",
  ...(process.env.NODE_ENV === "development" ? ["'unsafe-eval'"] : []),
  "https://www.googletagmanager.com",
  "https://translate.google.com",
  "https://translate.googleapis.com",
  "https://translate-pa.googleapis.com",
  "https://www.gstatic.com",
].join(" ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // A new value on every deployment: the care worker app uses it to offer "Update now".
  env: {
    NEXT_PUBLIC_BUILD_ID:
      process.env.VERCEL_GIT_COMMIT_SHA ??
      process.env.VERCEL_DEPLOYMENT_ID ??
      String(Date.now()),
    // Vercel Web Analytics only exists on Vercel's live site (not on previews or a developer's computer).
    NEXT_PUBLIC_VERCEL_ANALYTICS:
      process.env.VERCEL_ENV === "production" ? "1" : "",
  },
  // Staff upload photos (up to 10 MB) through server actions.
  experimental: { serverActions: { bodySizeLimit: "12mb" } },
  images: {
    remotePatterns: storageHost
      ? [
          {
            protocol: storageHost.protocol.replace(":", "") as "http" | "https",
            hostname: storageHost.hostname,
            port: storageHost.port,
            pathname: "/storage/v1/object/public/**",
          },
        ]
      : [],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Browsers must always use HTTPS for this site (2 years).
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          // No other site can frame these pages, inject a <base> tag, load plugins, have our forms
          // post somewhere else, or run scripts from places not listed in SCRIPT_SRC; any http://
          // link on the page is upgraded to https://.
          {
            key: "Content-Security-Policy",
            value: `script-src ${SCRIPT_SRC}; frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'; upgrade-insecure-requests`,
          },
          // Pages opened from this site can't reach back into it (and vice versa).
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin-allow-popups",
          },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
      {
        // Documents open in the dashboard's own viewer, so they may be framed by this
        // site only (never by other sites). Later rules override earlier ones.
        source: "/api/documents/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: `script-src ${SCRIPT_SRC}; frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'`,
          },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
      {
        // The care worker portal may ask for the phone's location (to confirm visits).
        // Location stays blocked on every other page. Later rules override earlier ones.
        source: "/portal/:path*",
        headers: [
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
        ],
      },
      {
        // Families can drop the home's map pin using their phone's location.
        source: "/family/:path*",
        headers: [
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
        ],
      },
      {
        // The "I need care" form can use the phone's location to pin where care will happen.
        source: "/register/:path*",
        headers: [
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
        ],
      },
    ];
  },
};

export default nextConfig;

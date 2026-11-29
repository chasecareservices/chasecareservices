"use client";

import { useEffect } from "react";

/** Last-resort page if even the site's outer frame fails to load. Plain styling, no site parts needed. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <html lang="en-GB">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#ffffff", color: "#1f1a24" }}>
        <main role="alert" style={{ maxWidth: 560, margin: "0 auto", padding: "80px 16px", textAlign: "center" }}>
          <h1 style={{ color: "#2a0644", fontSize: 30 }}>Something went wrong</h1>
          <p style={{ color: "#5b5363" }}>Sorry, we couldn&apos;t load Chase Care Services just now. Please try again in a moment.</p>
          <p style={{ marginTop: 32 }}>
            <button
              type="button"
              onClick={reset}
              style={{ minHeight: 48, padding: "0 24px", borderRadius: 999, border: 0, background: "#3b0a5e", color: "#fff", fontWeight: 600, fontSize: 16, cursor: "pointer" }}
            >
              Try again
            </button>
          </p>
          <p>
            {/* A full page load, since the app's own navigation may be what failed. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" style={{ color: "#3b0a5e", fontWeight: 600 }}>Go to the homepage</a>
          </p>
        </main>
      </body>
    </html>
  );
}

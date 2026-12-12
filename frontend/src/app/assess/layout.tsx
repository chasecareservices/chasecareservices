/* eslint-disable @next/next/no-img-element -- small logo */
import type { Metadata } from "next";

// Private links: never indexed, and the address is never passed on to other sites.
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function AssessLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-brand-50/40">
      <header className="border-b border-brand-100 bg-white">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3">
          <img src="/logo-512.png" alt="" width={40} height={40} className="h-10 w-10" />
          <span className="font-semibold text-brand-900">Chase Care Services · Assessment visit</span>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-2xl px-4 py-6">
        {children}
      </main>
    </div>
  );
}

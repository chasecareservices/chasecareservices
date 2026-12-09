"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const ITEMS = [
  { href: "/family", hash: "", label: "Home", icon: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /> },
  { href: "/family#reports", hash: "#reports", label: "Daily logs", icon: <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" /> },
  { href: "/family#plan", hash: "#plan", label: "Care plan", icon: <path d="M9 3h6l1 2h3v16H5V5h3zM9 12h6M9 16h4" /> },
  { href: "/family/payments", hash: "/payments", label: "Payments", icon: <path d="M3 6h18v12H3zM3 10h18M7 15h3" /> },
  { href: "/family#message", hash: "#message", label: "Message", icon: <path d="M4 5h16v11H8l-4 4z" /> },
];

/** Bottom tab bar for the family app, like the care worker app: icon and word, within thumb reach. */
export function FamilyNav() {
  const pathname = usePathname();
  const [hash, setHash] = useState("");
  useEffect(() => {
    const read = () => setHash(window.location.hash);
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [pathname]);
  const current = pathname.startsWith("/family/report") ? "#reports" : pathname.startsWith("/family/payments") ? "/payments" : pathname === "/family" ? (ITEMS.some((i) => i.hash === hash) ? hash : "") : null;

  return (
    <nav aria-label="Family app" className="fixed inset-x-0 bottom-0 z-40 border-t border-brand-100 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto grid max-w-3xl grid-cols-5">
        {ITEMS.map((item) => {
          const active = current === item.hash;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={() => setHash(item.hash)}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 text-sm font-semibold ${active ? "text-brand-800" : "text-muted hover:text-brand-800"}`}
              >
                <span className={`flex h-8 w-12 items-center justify-center rounded-full ${active ? "bg-brand-100" : ""}`}>
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    {item.icon}
                  </svg>
                </span>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

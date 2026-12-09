"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { CONSENT_COOKIE, readConsent } from "@/lib/consent";
import { popupAllowedOn, popupSeenKey } from "@/lib/flyers";

export type PopupData = {
  id: string;
  version: number;
  title: string;
  body: string | null;
  button_label: string | null;
  button_href: string | null;
  pages: "all" | "home";
  delay_seconds: number;
  image: { src: string; alt: string } | null;
};

/** Remembered for good when the visitor allowed preference storage, else for this visit only. */
function store() {
  try {
    return readConsent()?.preferences
      ? window.localStorage
      : window.sessionStorage;
  } catch {
    return null;
  }
}
function seen(key: string) {
  try {
    return (
      window.localStorage.getItem(key) === "1" ||
      window.sessionStorage.getItem(key) === "1"
    );
  } catch {
    return false;
  }
}

/**
 * A message for website visitors, shown once after a short wait, never over the cookie
 * banner, and never in the apps or on forms. Closes with Escape, the X, or a click outside.
 */
export function SitePopup({ popup }: { popup: PopupData }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);
  const key = popupSeenKey(popup.id, popup.version);

  const close = useCallback(() => {
    setOpen(false);
    try {
      store()?.setItem(key, "1");
    } catch {
      /* private browsing: it may show again next visit */
    }
    (opener.current as HTMLElement | null)?.focus?.();
  }, [key]);

  useEffect(() => {
    if (!popupAllowedOn(pathname, popup.pages) || seen(key)) return;
    let timer: ReturnType<typeof setTimeout>;
    const tryOpen = () => {
      // Wait until the cookie question has been answered.
      if (!document.cookie.includes(`${CONSENT_COOKIE}=`)) {
        timer = setTimeout(tryOpen, 2000);
        return;
      }
      opener.current = document.activeElement;
      setOpen(true);
    };
    timer = setTimeout(tryOpen, Math.max(0, popup.delay_seconds) * 1000);
    return () => clearTimeout(timer);
  }, [pathname, popup.pages, popup.delay_seconds, key]);

  useEffect(() => {
    if (!open) return;
    dialog.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "Tab" && dialog.current) {
        const items = [
          ...dialog.current.querySelectorAll<HTMLElement>("a[href], button"),
        ];
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close]);

  if (!open) return null;
  const external = popup.button_href?.startsWith("https://");
  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-4 sm:items-center"
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="site-popup-title"
        className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white shadow-2xl"
      >
        <button
          type="button"
          onClick={close}
          data-autofocus
          aria-label="Close"
          className="absolute top-3 right-3 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-brand-900 shadow ring-1 ring-brand-100 hover:bg-brand-50"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        {popup.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={popup.image.src}
            alt={popup.image.alt}
            width={540}
            height={540}
            className="mx-auto max-h-[45vh] w-auto max-w-full bg-brand-50 object-contain"
          />
        )}
        <div className="p-6">
          <h2
            id="site-popup-title"
            className="pr-10 text-2xl font-bold text-brand-900"
          >
            {popup.title}
          </h2>
          {popup.body && <p className="mt-2 text-ink">{popup.body}</p>}
          <div className="mt-5 flex flex-wrap gap-3">
            {popup.button_label &&
              popup.button_href &&
              (external ? (
                <a
                  href={popup.button_href}
                  onClick={close}
                  rel="noopener"
                  className="inline-flex min-h-11 items-center rounded-full bg-brand-800 px-5 font-semibold text-white hover:bg-brand-700"
                >
                  {popup.button_label}
                </a>
              ) : (
                <Link
                  href={popup.button_href}
                  onClick={close}
                  className="inline-flex min-h-11 items-center rounded-full bg-brand-800 px-5 font-semibold text-white hover:bg-brand-700"
                >
                  {popup.button_label}
                </Link>
              ))}
            <button
              type="button"
              onClick={close}
              className="inline-flex min-h-11 items-center rounded-full px-4 font-semibold text-brand-700 underline"
            >
              No thanks
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** Wait this long before showing the bar, so instant page changes don't flicker. */
const SHOW_AFTER_MS = 120;
/** Give up if a page never arrives (e.g. the network dropped). */
const GIVE_UP_MS = 15_000;

function isPageChange(url: URL) {
  return url.origin === location.origin && (url.pathname !== location.pathname || url.search !== location.search);
}

/**
 * A thin bar across the top of the screen from the moment someone clicks a link
 * (or sends a search/filter form) until the next page has arrived.
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [progress, setProgress] = useState<number | null>(null);
  const timers = useRef<{ show?: number; tick?: number; stop?: number; hide?: number }>({});

  const clear = () => {
    const t = timers.current;
    window.clearTimeout(t.show);
    window.clearInterval(t.tick);
    window.clearTimeout(t.stop);
    window.clearTimeout(t.hide);
    timers.current = {};
  };

  useEffect(() => {
    const start = () => {
      clear();
      timers.current.show = window.setTimeout(() => {
        setProgress(0.1);
        // Creep towards 90% while waiting; it only reaches 100% when the page arrives.
        timers.current.tick = window.setInterval(() => setProgress((p) => (p === null ? p : p + (0.9 - p) * 0.1)), 250);
      }, SHOW_AFTER_MS);
      timers.current.stop = window.setTimeout(() => {
        clear();
        setProgress(null);
      }, GIVE_UP_MS);
    };

    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a");
      if (!link || !link.href || link.hasAttribute("download")) return;
      if (link.target && link.target !== "_self") return;
      if (isPageChange(new URL(link.href, location.href))) start();
    };
    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement;
      // Search and filter forms load a new page; forms that save are covered by their own buttons.
      if (form.method.toLowerCase() !== "get" || (form.target && form.target !== "_self")) return;
      if (isPageChange(new URL(form.action, location.href))) start();
    };

    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      clear();
    };
  }, []);

  // The new page has arrived: finish the bar, then fade it away.
  useEffect(() => {
    const wasShowing = timers.current.tick !== undefined;
    clear();
    if (!wasShowing) {
      setProgress(null);
      return;
    }
    setProgress(1);
    timers.current.hide = window.setTimeout(() => setProgress(null), 300);
  }, [pathname, search]);

  if (progress === null) return null;
  return (
    <div
      role="progressbar"
      aria-label="Loading page"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      className="pointer-events-none fixed inset-x-0 top-0 z-[1000] h-[3px]"
    >
      <div
        className="h-full bg-accent-500 shadow-[0_0_8px_var(--color-accent-500)] transition-[width,opacity] duration-200 ease-out"
        style={{ width: `${progress * 100}%`, opacity: progress >= 1 ? 0 : 1 }}
      />
    </div>
  );
}

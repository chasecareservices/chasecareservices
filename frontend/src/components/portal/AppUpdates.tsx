"use client";

import { useEffect, useRef, useState } from "react";
import { APPS, type AppKey } from "@/lib/pwa/apps";

/**
 * Registers an app's service worker (care worker or family app) and, when a new version of the site is
 * published, shows "A new version is ready" with an Update now button.
 */
export function AppUpdates({ app = "worker" }: { app?: AppKey }) {
  const { sw, scope } = APPS[app];
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [updating, setUpdating] = useState(false);
  // Reload only after the care worker taps "Update now" (never on first install, which could lose a half-typed report).
  const wantReload = useRef(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let reg: ServiceWorkerRegistration | undefined;
    const watch = (r: ServiceWorkerRegistration) => {
      if (r.waiting && navigator.serviceWorker.controller) setWaiting(r.waiting);
      r.addEventListener("updatefound", () => {
        const sw = r.installing;
        sw?.addEventListener("statechange", () => {
          // Only offer an update if this phone already had the app running (not the first install).
          if (sw.state === "installed" && navigator.serviceWorker.controller) setWaiting(sw);
        });
      });
    };
    navigator.serviceWorker
      .register(sw, { scope })
      .then((r) => {
        reg = r;
        watch(r);
      })
      .catch(() => undefined);

    const onController = () => {
      if (!wantReload.current) return;
      wantReload.current = false;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onController);

    // Look for a new version when the app is opened again, and every 30 minutes while it is open.
    const check = () => {
      if (document.visibilityState === "visible") reg?.update().catch(() => undefined);
    };
    document.addEventListener("visibilitychange", check);
    const timer = window.setInterval(check, 30 * 60_000);
    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", onController);
      document.removeEventListener("visibilitychange", check);
      window.clearInterval(timer);
    };
  }, [sw, scope]);

  if (!waiting) return null;
  return (
    <div role="status" className="fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 px-4">
      <div className="mx-auto flex max-w-xl items-center gap-3 rounded-2xl bg-brand-900 p-4 text-white shadow-lg">
        <p className="flex-1 text-sm">
          <strong className="block text-base">A new version is ready</strong>
          Update now to get the latest changes.
        </p>
        <button
          type="button"
          disabled={updating}
          onClick={() => {
            setUpdating(true);
            wantReload.current = true;
            waiting.postMessage({ type: "SKIP_WAITING" });
          }}
          className="min-h-11 shrink-0 rounded-full bg-accent-500 px-5 text-sm font-bold text-brand-950 hover:bg-accent-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white disabled:opacity-70"
        >
          {updating ? "Updating…" : "Update now"}
        </button>
      </div>
    </div>
  );
}

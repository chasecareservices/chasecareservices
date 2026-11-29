"use client";

import { useEffect, useState } from "react";
import { APPS, type AppKey } from "@/lib/pwa/apps";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Invites the person to add the app to their home screen (Android button, iPhone instructions). */
export function InstallApp({ app = "worker" }: { app?: AppKey }) {
  const { name, installKey: KEY } = APPS[app];
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(KEY) === "1";
    } catch {
      /* private mode */
    }
    if (standalone || dismissed) return;
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setIos(isIos);
    setHidden(!isIos);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallEvent);
      setHidden(false);
    };
    const onInstalled = () => setHidden(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [KEY]);

  if (hidden) return null;
  const dismiss = () => {
    setHidden(true);
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      /* ignore */
    }
  };
  return (
    <section aria-labelledby="install-h" className="mt-4 rounded-2xl bg-white p-4 ring-1 ring-brand-100">
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/app-icons/icon-192.png" alt="" width={48} height={48} className="h-12 w-12 rounded-xl" />
        <div className="flex-1">
          <h2 id="install-h" className="font-semibold text-brand-900">
            Add {name} to your home screen
          </h2>
          {ios && !event ? (
            <p className="mt-1 text-sm text-muted">
              In Safari, tap the <strong className="text-brand-900">Share</strong> button, then <strong className="text-brand-900">Add to Home Screen</strong>.
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted">{app === "worker" ? "Open your visits in one tap, like an app." : "See visit updates in one tap, like an app."}</p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {event && (
              <button
                type="button"
                onClick={async () => {
                  await event.prompt();
                  await event.userChoice.catch(() => undefined);
                  setEvent(null);
                  setHidden(true);
                }}
                className="min-h-11 rounded-full bg-brand-800 px-5 text-sm font-semibold text-white hover:bg-brand-700"
              >
                Install the app
              </button>
            )}
            <button type="button" onClick={dismiss} className="min-h-11 rounded-full px-3 text-sm font-semibold text-brand-800 underline-offset-4 hover:underline">
              Not now
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

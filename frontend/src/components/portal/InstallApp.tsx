"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { APPS, type AppKey } from "@/lib/pwa/apps";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
type Device = "unknown" | "ios" | "android" | "desktop";

function ShareIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="inline h-5 w-5 -translate-y-0.5 text-blue-600" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
    </svg>
  );
}

/**
 * Invites the person to install the app on their phone: a one-tap Install button where the
 * browser offers it (Android, desktop Chrome/Edge), step-by-step help on iPhone and in other
 * browsers. `place="login"` is the sign-in page version, which also helps computer users.
 */
export function InstallApp({ app = "worker", place = "home" }: { app?: AppKey; place?: "home" | "login" }) {
  const { name, installKey: KEY, icon } = APPS[app];
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [device, setDevice] = useState<Device>("unknown");
  const [hidden, setHidden] = useState(true);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone) return;
    let dismissed = false;
    try {
      dismissed = place === "home" && localStorage.getItem(KEY) === "1";
    } catch {
      /* private mode */
    }
    const ua = navigator.userAgent;
    const d: Device = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ? "ios" : /android/i.test(ua) ? "android" : "desktop";
    setDevice(d);
    // Phones always get help; computers only on the sign-in page (or once the browser offers to install).
    const forced = new URLSearchParams(window.location.search).get("install") === "1";
    if (!dismissed || forced) setHidden(d === "desktop" && place !== "login");
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallEvent);
      if (!dismissed || forced) setHidden(false);
    };
    const onInstalled = () => {
      setInstalled(true);
      setEvent(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [KEY, place]);

  if (hidden) return null;
  const dismiss = () => {
    setHidden(true);
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      /* ignore */
    }
  };

  const login = place === "login";
  return (
    <section aria-labelledby={`install-${app}-h`} className={`${login ? "mt-8" : "mt-4"} rounded-2xl bg-gradient-to-br from-brand-50 to-white p-4 ring-1 ring-brand-100`}>
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={icon} alt="" width={52} height={52} className="h-13 w-13 shrink-0 rounded-[14px] shadow-sm ring-1 ring-black/5" />
        <div className="min-w-0 flex-1">
          <h2 id={`install-${app}-h`} className="font-semibold text-brand-900">
            {installed ? `${name} is installed` : `Get the ${name} app`}
          </h2>
          {installed ? (
            <p className="mt-1 text-sm text-muted">Open it from your home screen. You can close this browser tab.</p>
          ) : event ? (
            <p className="mt-1 text-sm text-muted">Free, no app store needed. It opens full screen from your home screen and can send you notifications.</p>
          ) : device === "ios" ? (
            <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-sm text-muted">
              <li>
                Tap <ShareIcon /> <strong className="text-brand-900">Share</strong> (bottom of the screen in Safari).
              </li>
              <li>
                Scroll down and tap <strong className="text-brand-900">Add to Home Screen</strong>, then <strong className="text-brand-900">Add</strong>.
              </li>
            </ol>
          ) : device === "android" ? (
            <p className="mt-1 text-sm text-muted">
              Open the browser menu <strong className="text-brand-900">⋮</strong> and tap <strong className="text-brand-900">Install app</strong> or <strong className="text-brand-900">Add to Home screen</strong>. Works best in Chrome.
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted">
              It&apos;s made for your phone. On your phone, open{" "}
              <Link href="/app" className="font-semibold text-brand-800 underline">
                chasecareservices.org/app
              </Link>{" "}
              or scan the code there.
            </p>
          )}
          {!installed && (
            <div className="mt-3 flex flex-wrap gap-2">
              {event && (
                <button
                  type="button"
                  onClick={async () => {
                    await event.prompt();
                    const choice = await event.userChoice.catch(() => ({ outcome: "dismissed" }));
                    setEvent(null);
                    if (choice.outcome === "accepted") setInstalled(true);
                  }}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand-800 px-5 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
                  </svg>
                  Install the app
                </button>
              )}
              {!login && (
                <button type="button" onClick={dismiss} className="min-h-11 rounded-full px-3 text-sm font-semibold text-brand-800 underline-offset-4 hover:underline">
                  Not now
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

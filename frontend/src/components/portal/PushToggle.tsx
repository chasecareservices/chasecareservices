"use client";

import { useEffect, useState } from "react";
import { removePushSubscription, savePushSubscription } from "@/app/push-actions";
import { APPS, VAPID_PUBLIC_KEY, type AppKey, vapidKeyBytes } from "@/lib/pwa/apps";

type State = "checking" | "unsupported" | "install-first" | "off" | "on" | "blocked";

/** Lets the person switch phone notifications on or off for this app, on this phone. */
export function PushToggle({ app }: { app: AppKey }) {
  const { scope, sw, name } = APPS[app];
  const [state, setState] = useState<State>("checking");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!VAPID_PUBLIC_KEY) return setState("unsupported");
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setState(ios && !standalone ? "install-first" : "unsupported");
      if (Notification.permission === "denied") return setState("blocked");
      const reg = await navigator.serviceWorker.getRegistration(scope);
      const sub = await reg?.pushManager.getSubscription();
      setState(sub && Notification.permission === "granted" ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, [scope]);

  async function turnOn() {
    setBusy(true);
    setError(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "blocked" : "off");
        return;
      }
      const reg = (await navigator.serviceWorker.getRegistration(scope)) ?? (await navigator.serviceWorker.register(sw, { scope }));
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: vapidKeyBytes(VAPID_PUBLIC_KEY) as BufferSource }));
      const res = await savePushSubscription(app, sub.toJSON());
      if (!res.ok) throw new Error("save");
      setState("on");
    } catch {
      setError("Notifications couldn't be switched on. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration(scope);
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(app, sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  if (state === "checking" || state === "unsupported") return null;
  const what = app === "worker" ? "new or cancelled visits, reviewed reports, document reminders and news from the office" : "new visit updates and news from the office";
  return (
    <section aria-labelledby={`push-h-${app}`} className="rounded-2xl bg-white p-4 ring-1 ring-brand-100">
      <h2 id={`push-h-${app}`} className="font-semibold text-brand-900">
        Phone notifications {state === "on" && <span className="ml-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800">On</span>}
      </h2>
      {state === "install-first" ? (
        <p className="mt-1 text-sm text-muted">On iPhone, add {name} to your home screen first (Share, then Add to Home Screen), then open it from there to switch notifications on.</p>
      ) : state === "blocked" ? (
        <p className="mt-1 text-sm text-muted">Notifications are blocked for this site. To get them, allow notifications in your phone&apos;s settings for this app or browser, then come back here.</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted">
            {state === "on" ? `This phone gets a notification about ${what}.` : `Get a notification on this phone about ${what}, even when the app is closed.`}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={state === "on" ? turnOff : turnOn}
            className={`mt-3 min-h-11 rounded-full px-5 text-sm font-semibold disabled:opacity-70 ${state === "on" ? "text-brand-800 ring-1 ring-brand-300 hover:bg-brand-50" : "bg-brand-800 text-white hover:bg-brand-700"}`}
          >
            {busy ? "Please wait…" : state === "on" ? "Turn off on this phone" : "Turn on notifications"}
          </button>
          {error && (
            <p role="alert" className="mt-2 text-sm text-red-800">
              {error}
            </p>
          )}
        </>
      )}
    </section>
  );
}

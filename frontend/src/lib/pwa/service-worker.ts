import { APPS, type AppKey } from "./apps";

/**
 * The service worker for an installable app. Its version changes with every deployment, so
 * installed apps offer "Update now". Pages are never stored on the phone (they hold care
 * information): only the offline page and icons. It also shows phone notifications.
 */
export function serviceWorkerSource(app: AppKey): string {
  const a = APPS[app];
  const version = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";
  return `
const VERSION = ${JSON.stringify(version)};
const SCOPE = ${JSON.stringify(a.scope)};
const CACHE = ${JSON.stringify(`${app}-app-`)} + VERSION;
const OFFLINE = ${JSON.stringify(a.offline)};
const KEEP = [OFFLINE, "/app-icons/icon-192.png", "/app-icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(KEEP)));
  // Wait for the person to tap "Update now" before taking over.
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(${JSON.stringify(`${app}-app-`)}) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
  if (event.data && event.data.type === "VERSION" && event.ports[0]) event.ports[0].postMessage(VERSION);
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE)));
    return;
  }
  if (KEEP.includes(url.pathname)) event.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});

// Phone notifications.
self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { body: event.data ? event.data.text() : "" }; }
  const url = typeof d.url === "string" && d.url.startsWith(SCOPE) ? d.url : SCOPE;
  event.waitUntil(self.registration.showNotification(d.title || ${JSON.stringify(a.name)}, {
    body: d.body || "",
    icon: "/app-icons/icon-192.png",
    badge: "/app-icons/badge-96.png",
    tag: d.tag || undefined,
    data: { url },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || SCOPE;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      if (new URL(c.url).pathname.startsWith(SCOPE) && "focus" in c) {
        await c.focus();
        if ("navigate" in c) await c.navigate(url).catch(() => undefined);
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});
`;
}

export function serviceWorkerResponse(app: AppKey) {
  return new Response(serviceWorkerSource(app), {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Service-Worker-Allowed": APPS[app].scope,
    },
  });
}

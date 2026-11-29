/**
 * Service worker for the care worker app (My ChaseCare).
 * Its version changes with every deployment, so installed apps notice the new version and
 * offer "Update now". Pages are never stored on the phone (they hold care information):
 * only the offline page and the app icons are kept.
 */
const VERSION = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";

const SW = `
const VERSION = ${JSON.stringify(VERSION)};
const CACHE = "mychasecare-" + VERSION;
const OFFLINE = "/portal-offline.html";
const KEEP = [OFFLINE, "/app-icons/icon-192.png", "/app-icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(KEEP)));
  // Wait for the care worker to tap "Update now" (see message below) before taking over.
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("mychasecare-") && k !== CACHE).map((k) => caches.delete(k))))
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
  // Pages: always from the network; if there is no connection, show the offline page.
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE)));
    return;
  }
  if (KEEP.includes(url.pathname)) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
  }
});
`;

export function GET() {
  return new Response(SW, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Service-Worker-Allowed": "/portal",
    },
  });
}

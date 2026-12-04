/** The two installable apps: the care worker portal and the family portal. No server code. */
export type AppKey = "worker" | "family";

export const APPS = {
  worker: { key: "worker", name: "My ChaseCare", icon: "/app-icons/icon-192.png", login: "/portal/login", scope: "/portal", sw: "/portal-sw.js", offline: "/portal-offline.html", installKey: "mychasecare-install-hidden" },
  family: { key: "family", name: "ChaseCare Family", icon: "/app-icons/family-icon-192.png", login: "/family/login", scope: "/family", sw: "/family-sw.js", offline: "/family-offline.html", installKey: "chasecare-family-install-hidden" },
} as const;

/** The public key phones use to check notifications really come from us (safe to show). */
export const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

/** Turns the base64url VAPID key into the bytes PushManager.subscribe() needs. */
export function vapidKeyBytes(key: string): Uint8Array {
  const pad = "=".repeat((4 - (key.length % 4)) % 4);
  const raw = atob((key + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

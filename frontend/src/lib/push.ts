import "server-only";
import webpush from "web-push";
import { createSecretClient } from "@/lib/supabase/server-auth";
import type { AppKey } from "@/lib/pwa/apps";

/** A phone notification. Never put health details in it: it can show on a locked screen. */
export type PushMessage = { title: string; body: string; url: string; tag?: string };
export type PushResult = { sent: number; reason?: "not-configured" | "no-subscribers" };

let configured: boolean | null = null;
function setup() {
  if (configured !== null) return configured;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT ?? process.env.NEXT_PUBLIC_SITE_URL ?? "https://chasecareservices.com";
  configured = !!(pub && priv);
  if (configured) webpush.setVapidDetails(subject, pub!, priv!);
  return configured;
}

/**
 * Sends a notification to every phone the given people have switched notifications on for, in that app.
 * Phones that have cancelled are removed. Never throws: notifications must not break the page.
 */
export async function sendPush(userIds: string[], app: AppKey, msg: PushMessage): Promise<PushResult> {
  try {
    if (!setup()) return { sent: 0, reason: "not-configured" };
    const ids = [...new Set(userIds)].filter(Boolean);
    const db = createSecretClient();
    if (!ids.length || !db) return { sent: 0, reason: "no-subscribers" };
    const { data: subs } = await db.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("app", app).in("user_id", ids);
    if (!subs?.length) return { sent: 0, reason: "no-subscribers" };
    const payload = JSON.stringify({ title: msg.title.slice(0, 80), body: msg.body.slice(0, 200), url: msg.url, tag: msg.tag });
    const gone: string[] = [];
    const ok: string[] = [];
    await Promise.all(
      subs.map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24, timeout: 8000 });
          ok.push(s.id);
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) gone.push(s.id);
        }
      }),
    );
    if (gone.length) await db.from("push_subscriptions").delete().in("id", gone);
    if (ok.length) await db.from("push_subscriptions").update({ last_used_at: new Date().toISOString() }).in("id", ok);
    return { sent: ok.length };
  } catch {
    return { sent: 0 };
  }
}

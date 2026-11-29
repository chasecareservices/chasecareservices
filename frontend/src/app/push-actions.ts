"use server";

import { headers } from "next/headers";
import { requireFamily } from "@/lib/family/session";
import { requireWorker } from "@/lib/portal/session";
import type { AppKey } from "@/lib/pwa/apps";
import { createSecretClient } from "@/lib/supabase/server-auth";

type Sub = { endpoint?: string; keys?: { p256dh?: string; auth?: string } };

async function who(app: AppKey) {
  return app === "worker" ? requireWorker() : requireFamily();
}

/** Saves this phone so it receives notifications for the signed-in person in this app. */
export async function savePushSubscription(app: AppKey, sub: Sub): Promise<{ ok: boolean }> {
  if (app !== "worker" && app !== "family") return { ok: false };
  const session = await who(app);
  const endpoint = String(sub?.endpoint ?? "");
  const p256dh = String(sub?.keys?.p256dh ?? "");
  const auth = String(sub?.keys?.auth ?? "");
  if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000 || !p256dh || p256dh.length > 200 || !auth || auth.length > 100) return { ok: false };
  const db = createSecretClient();
  if (!db) return { ok: false };
  // A phone belongs to whoever last switched notifications on with it (e.g. a shared family phone).
  const ua = ((await headers()).get("user-agent") ?? "").slice(0, 300) || null;
  const { error } = await db
    .from("push_subscriptions")
    .upsert({ user_id: session.user.id, app, endpoint, p256dh, auth, user_agent: ua }, { onConflict: "endpoint" });
  return { ok: !error };
}

/** Stops notifications to this phone. */
export async function removePushSubscription(app: AppKey, endpoint: string): Promise<{ ok: boolean }> {
  if (app !== "worker" && app !== "family") return { ok: false };
  const session = await who(app);
  await session.supabase.from("push_subscriptions").delete().eq("endpoint", String(endpoint).slice(0, 1000));
  return { ok: true };
}

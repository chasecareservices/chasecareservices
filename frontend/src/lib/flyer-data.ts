import "server-only";
import { cache } from "react";
import { getSiteSettings } from "@/lib/content";
import type { FlyerContact, FlyerData } from "@/lib/flyer-render";
import { getServerClient } from "@/lib/supabase/client";

export const FLYER_COLUMNS =
  "id, slug, name, headline, subheading, points, call_to_action, link_path, photo_path, design_path, theme, is_published, updated_at";

/** A published flyer, as anyone can see it. */
export const getPublishedFlyer = cache(async (slug: string) => {
  const db = getServerClient();
  if (!db || !/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const { data } = await db
    .from("flyers")
    .select(FLYER_COLUMNS)
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();
  return data;
});

export function siteOrigin(request?: Request) {
  return (
    process.env.NEXT_PUBLIC_SITE_URL ??
    (request ? new URL(request.url).origin : "http://localhost:3000")
  ).replace(/\/$/, "");
}

export async function flyerContact(site: string): Promise<FlyerContact> {
  const s = await getSiteSettings();
  return {
    phone: s.phone ?? null,
    whatsapp: s.whatsapp_number ?? null,
    site,
    organisation: s.organisation_name || "Chase Care Services",
  };
}

export const asFlyerData = (f: {
  slug: string;
  headline: string;
  subheading: string | null;
  points: string[] | null;
  call_to_action: string;
  photo_path: string | null;
  design_path?: string | null;
  theme: string;
}): FlyerData => ({
  slug: f.slug,
  headline: f.headline,
  subheading: f.subheading,
  points: f.points ?? [],
  call_to_action: f.call_to_action,
  photo_path: f.photo_path,
  theme: f.theme,
  design_path: f.design_path ?? null,
});

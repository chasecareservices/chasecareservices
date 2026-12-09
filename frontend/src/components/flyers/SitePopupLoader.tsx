import { SitePopup, type PopupData } from "@/components/flyers/SitePopup";
import { getServerClient } from "@/lib/supabase/client";

/** The live website pop-up, if there is one (the newest that is on today). */
export async function SitePopupLoader() {
  const db = getServerClient();
  if (!db) return null;
  const { data: p } = await db
    .from("site_popups")
    .select("id, version, title, body, button_label, button_href, pages, delay_seconds, flyer:flyers(slug, headline, subheading, updated_at, is_published)")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!p) return null;
  const flyer = p.flyer as unknown as { slug: string; headline: string; subheading: string | null; updated_at: string; is_published: boolean } | null;
  const data: PopupData = {
    id: p.id,
    version: p.version,
    title: p.title,
    body: p.body,
    button_label: p.button_label ?? (flyer ? "Find out more" : null),
    button_href: p.button_href ?? (flyer ? `/flyers/${flyer.slug}` : null),
    pages: p.pages === "home" ? "home" : "all",
    delay_seconds: p.delay_seconds,
    image: flyer ? { src: `/flyers/${flyer.slug}/image?size=square&v=${encodeURIComponent(flyer.updated_at)}`, alt: `${flyer.headline}. ${flyer.subheading ?? ""}` } : null,
  };
  return <SitePopup popup={data} />;
}

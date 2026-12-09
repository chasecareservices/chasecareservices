/** Flyers: shared rules and share links. No server code here, so it can be unit tested. */

export const FLYER_THEMES = {
  purple: { label: "Purple", panel: "#3b0a5e", text: "#ffffff", muted: "#e9dcf5", accent: "#f89a00", tick: "#f89a00" },
  orange: { label: "Orange", panel: "#f89a00", text: "#1d0533", muted: "#3b0a5e", accent: "#3b0a5e", tick: "#3b0a5e" },
  light: { label: "Light", panel: "#ffffff", text: "#3b0a5e", muted: "#4b4453", accent: "#f89a00", tick: "#f89a00" },
} as const;
export type FlyerTheme = keyof typeof FLYER_THEMES;
export const isFlyerTheme = (v: unknown): v is FlyerTheme => typeof v === "string" && v in FLYER_THEMES;

export const FLYER_SIZES = {
  square: { label: "Square image (WhatsApp, Facebook, Instagram)", width: 1080, height: 1080 },
  a4: { label: "A4 portrait", width: 1240, height: 1754 },
} as const;
export type FlyerSize = keyof typeof FLYER_SIZES;
export const isFlyerSize = (v: unknown): v is FlyerSize => typeof v === "string" && v in FLYER_SIZES;

/** Photos already used on the website, which can go on a flyer. */
export const FLYER_PHOTOS: { path: string; label: string }[] = [
  { path: "/images/hero/slide-2-home-care.jpg", label: "Caregiver helping an older woman walk at home" },
  { path: "/images/home/home-diaspora.jpg", label: "Caregiver hugging an older woman on the sofa" },
  { path: "/images/hero/slide-3-diaspora.jpg", label: "Caregiver and older woman on a video call" },
  { path: "/images/pexels/carer-playing-with-children.jpg", label: "Carer playing with two boys" },
  { path: "/images/pexels/reading-with-child.jpg", label: "Carer reading with a young girl" },
  { path: "/images/services/disability-support-1.jpg", label: "Support worker with a young girl in a classroom" },
  { path: "/images/pexels/parent-reading-with-baby.jpg", label: "Parent reading with a baby" },
  { path: "/images/pexels/academy-classroom.jpg", label: "Training session in a classroom" },
  { path: "/images/pexels/nurses-in-uniform.jpg", label: "Four nurses in uniform" },
  { path: "/images/pexels/nurse-portrait-wide.jpg", label: "Nurse portrait" },
  { path: "/images/courses/dementia-care.jpg", label: "Caregiver holding hands with two older women" },
  { path: "/images/home/home-community.jpg", label: "Community meeting around a table" },
  { path: "/images/pexels/wellbeing-conversation.jpg", label: "Women talking together on sofas" },
  { path: "/images/pexels/team-meeting.jpg", label: "Team meeting" },
];

/** "home-care" from "Home Care!" */
export function slugify(text: string) {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");
}

/** Only pages on this website: "/care-services/home-care", "/academy#courses". */
export function cleanLinkPath(raw: string): string | null {
  let v = raw.trim();
  try {
    if (/^https?:\/\//i.test(v)) {
      const u = new URL(v);
      v = `${u.pathname}${u.search}${u.hash}`;
    }
  } catch {
    return null;
  }
  if (!v.startsWith("/")) v = `/${v}`;
  return /^\/[A-Za-z0-9/_#?=&.-]*$/.test(v) && v.length <= 200 && !v.startsWith("//") ? v : null;
}

/** Bullet points: one per line, at most 5, each at most 80 characters. */
export function cleanPoints(raw: string) {
  return raw
    .split(/\r?\n/)
    .map((l) => l.replace(/^[\s•*\-–]+/, "").trim())
    .filter(Boolean)
    .slice(0, 5)
    .map((l) => l.slice(0, 80));
}

export const flyerPageUrl = (site: string, slug: string) => `${site}/flyers/${slug}`;
export const flyerImageUrl = (site: string, slug: string, size: FlyerSize = "square", v?: string) => `${site}/flyers/${slug}/image?size=${size}${v ? `&v=${encodeURIComponent(v)}` : ""}`;

export function shareLinks(site: string, f: { slug: string; headline: string; subheading: string | null }) {
  const url = flyerPageUrl(site, f.slug);
  const text = `${f.headline}${f.subheading ? ` – ${f.subheading}` : ""}\n${url}`;
  return {
    url,
    whatsapp: `https://wa.me/?text=${encodeURIComponent(text)}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
  };
}

/** Which website pages a pop-up shows on. Never on the dashboard, apps or forms people are filling in. */
export function popupAllowedOn(pathname: string, pages: "all" | "home") {
  if (/^\/(admin|portal|family|learn|api|register|flyers)(\/|$)/.test(pathname)) return false;
  if (/\/(apply|register)(\/|$)/.test(pathname)) return false;
  return pages === "all" || pathname === "/";
}

export const popupSeenKey = (id: string, version: number) => `ccs-popup-${id}-v${version}`;

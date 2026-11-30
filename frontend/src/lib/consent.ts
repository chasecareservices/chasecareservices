/**
 * The visitor's cookie choice, kept in one small first-party cookie.
 *
 * Categories (keep in step with src/lib/legal/cookie-policy.ts):
 *   necessary    always on: signing in, remembering this choice
 *   preferences  optional: the language menu (Google Translate sets its own cookies)
 *   analytics    optional: Google Analytics visitor statistics (sets _ga cookies)
 * Vercel Web Analytics needs no consent: it sets no cookies and keeps no personal data.
 * The site has no advertising cookies. If a new kind is added, add a category here,
 * ask for it in the banner, and bump CONSENT_VERSION so everyone is asked again.
 */
export const CONSENT_COOKIE = "chase_consent";
export const CONSENT_VERSION = 2;
export const CONSENT_MAX_AGE = 60 * 60 * 24 * 180; // ask again after 6 months
export const OPEN_SETTINGS_EVENT = "chase:cookie-settings";

export type Consent = { preferences: boolean; analytics: boolean; at: string };
export type ConsentChoice = Omit<Consent, "at">;

export function serializeConsent(c: Consent) {
  return encodeURIComponent(
    `${CONSENT_VERSION}|${c.preferences ? 1 : 0}|${c.analytics ? 1 : 0}|${c.at}`,
  );
}

/** The saved choice, or null if none (or from an older version of the banner). */
export function parseConsent(cookieHeader: string): Consent | null {
  const raw = cookieHeader
    .split(";")
    .map((p) => p.trim())
    .find((p) => p.startsWith(`${CONSENT_COOKIE}=`))
    ?.slice(CONSENT_COOKIE.length + 1);
  if (!raw) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  const [version, prefs, stats, at] = decoded.split("|");
  const flag = (v: string | undefined) => v === "0" || v === "1";
  if (
    Number(version) !== CONSENT_VERSION ||
    !flag(prefs) ||
    !flag(stats) ||
    !at
  )
    return null;
  return { preferences: prefs === "1", analytics: stats === "1", at };
}

/** Browser only: the saved choice. */
export function readConsent(): Consent | null {
  return typeof document === "undefined" ? null : parseConsent(document.cookie);
}

/** Browser only: saves the choice and tells the rest of the page. */
export function saveConsent(choice: ConsentChoice) {
  const consent: Consent = { ...choice, at: new Date().toISOString() };
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${serializeConsent(consent)}; path=/; max-age=${CONSENT_MAX_AGE}; SameSite=Lax${secure}`;
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: consent }));
  return consent;
}

/** Fired with the new Consent whenever the visitor saves a choice. */
export const CONSENT_EVENT = "chase:consent";

export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_SETTINGS_EVENT));
}

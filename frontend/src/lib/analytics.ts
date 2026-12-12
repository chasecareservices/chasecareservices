/**
 * What the visitor statistics (Vercel Web Analytics and Google Analytics) may see.
 * Only public pages are counted, and private links (tokens in the address) are
 * shortened so nobody's token ends up in a report. No server code: unit tested.
 */

/** Signed-in areas and system addresses: never counted. */
const PRIVATE = /^\/(admin|portal|family|learn|api|assess)(\/|$)/;
/** Pages whose last part of the address is someone's private token. */
const TOKEN_PAGES =
  /^\/(events\/cancel|newsletter\/unsubscribe|newsletter\/confirm)\/[^/]+/;

/** The address to report for a page, or null if the page must not be counted. */
export function analyticsPath(pathname: string): string | null {
  const path = pathname.split(/[?#]/)[0] || "/";
  if (PRIVATE.test(path)) return null;
  const m = path.match(TOKEN_PAGES);
  return m ? `/${m[1]}/[token]` : path;
}

/** The full address to report (no query string or #fragment, which can hold personal details), or null. */
export function analyticsUrl(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const path = analyticsPath(u.pathname);
  return path === null ? null : `${u.origin}${path}`;
}

/** A Google Analytics measurement ID looks like G-XXXXXXXXXX. */
export const isMeasurementId = (id: string | undefined): id is string =>
  !!id && /^G-[A-Z0-9]{4,20}$/.test(id);

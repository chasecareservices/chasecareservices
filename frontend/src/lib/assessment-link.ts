/** Links that let an assessor fill in a visit without a password. */

export const LINK_TOKEN = /^[A-Za-z0-9_-]{32,64}$/;
/** How long a link keeps working after the visit (or after it is made, if no visit time). */
export const LINK_DAYS_AFTER_VISIT = 7;

export const assessmentLinkUrl = (site: string, token: string) => `${site.replace(/\/$/, "")}/assess/${token}`;

/** When a new link stops working: a week after the visit, and never sooner than a week from now. */
export function linkExpiry(visitAt: string | null, now = new Date()): string {
  const base = Math.max(now.getTime(), visitAt ? new Date(visitAt).getTime() || 0 : 0);
  return new Date(base + LINK_DAYS_AFTER_VISIT * 86400_000).toISOString();
}

/** The WhatsApp message with the link (name and time only, no health details). */
export function linkMessage(p: { personName: string; visitAt: string | null; url: string; organisation?: string }) {
  const when = p.visitAt
    ? new Date(p.visitAt).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Accra" })
    : null;
  return [
    `Hello, this is ${p.organisation ?? "Chase Care Services"}.`,
    `Here is the assessment visit form for ${p.personName}${when ? ` (${when})` : ""}.`,
    `Open it on your phone at the visit, enter your name, fill it in and send it to the office. No password needed:`,
    p.url,
    `Please don't share this link.`,
  ].join("\n");
}

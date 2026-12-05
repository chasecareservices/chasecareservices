import { siteUrl } from "@/lib/email/notify";

// Rebuilt once a day, so Expires always stays about six months away (RFC 9116 wants under a year).
export const revalidate = 86400;

/** Served at /.well-known/security.txt (see the rewrite in next.config.ts). */
export async function GET() {
  const site = (await siteUrl()).replace(/\/$/, "");
  const expires = new Date(Date.now() + 182 * 24 * 60 * 60 * 1000);
  expires.setUTCHours(0, 0, 0, 0);
  const body = [
    "# Found a security problem on this website? Please tell us privately so we can fix it.",
    "# Please don't include anyone's personal or health information in your report.",
    `Contact: ${site}/contact`,
    `Expires: ${expires.toISOString()}`,
    "Preferred-Languages: en",
    `Canonical: ${site}/.well-known/security.txt`,
    "",
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

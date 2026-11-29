/**
 * Structured data (schema.org JSON-LD) so Google and Bing show the organisation's
 * name, logo and contact details in search results. No server-only code: unit tested.
 */
export type OrgInput = {
  site: string;
  name: string;
  description?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  sameAs?: string[];
};

export function organisationJsonLd(o: OrgInput) {
  const site = o.site.replace(/\/$/, "");
  const org: Record<string, unknown> = {
    "@type": "Organization",
    "@id": `${site}/#organization`,
    name: o.name,
    url: `${site}/`,
    logo: { "@type": "ImageObject", url: `${site}/logo-512.png`, width: 512, height: 512 },
  };
  if (o.description) org.description = o.description;
  if (o.email) org.email = o.email;
  if (o.phone) org.telephone = o.phone;
  if (o.address) org.address = { "@type": "PostalAddress", streetAddress: o.address, addressCountry: "GH" };
  if (o.phone || o.email)
    org.contactPoint = [{ "@type": "ContactPoint", contactType: "customer service", ...(o.phone ? { telephone: o.phone } : {}), ...(o.email ? { email: o.email } : {}), areaServed: "GH", availableLanguage: ["en"] }];
  const sameAs = (o.sameAs ?? []).filter((u) => /^https:\/\//.test(u));
  if (sameAs.length) org.sameAs = sameAs;
  return {
    "@context": "https://schema.org",
    "@graph": [
      org,
      { "@type": "WebSite", "@id": `${site}/#website`, name: o.name, url: `${site}/`, publisher: { "@id": `${site}/#organization` }, inLanguage: "en-GB" },
    ],
  };
}

/** Safe to place inside <script type="application/ld+json">. */
export const jsonLdString = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");

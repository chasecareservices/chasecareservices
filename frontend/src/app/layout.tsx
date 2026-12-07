import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource/cinzel/600.css";
import "@fontsource/cinzel/700.css";
import "./globals.css";
import { headers } from "next/headers";
import { Suspense } from "react";
import { A11yMenu } from "@/components/A11yMenu";
import { SiteAnalytics } from "@/components/analytics/SiteAnalytics";
import { NavigationProgress } from "@/components/feedback/NavigationProgress";
import { TranslateLoader } from "@/components/language/TranslateLoader";
import { A11Y_BOOT_SCRIPT } from "@/lib/a11y";
import { NONCE_HEADER } from "@/lib/security/csp";
import { TRUSTED_TYPES_BOOT_SCRIPT } from "@/lib/security/trusted-types";
import { socialEntries } from "@/components/SocialLinks";
import { getSiteSettings } from "@/lib/content";
import { jsonLdString, organisationJsonLd } from "@/lib/structured-data";

export const viewport: Viewport = {
  themeColor: "#3b0a5e",
};

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const seo = (settings.default_seo ?? {}) as {
    title?: string;
    description?: string;
  };
  const title =
    seo.title ?? `${settings.organisation_name} — ${settings.tagline}`;
  const description =
    seo.description ??
    "Trusted home care, caregiver training and family support in Ghana and across the diaspora. Trained, compassionate caregivers in the comfort of your home.";
  return {
    metadataBase: new URL(
      process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
    ),
    title: { default: title, template: `%s | ${settings.organisation_name}` },
    description,
    // What WhatsApp, Facebook, LinkedIn, X and others show when someone shares a link.
    // Each page's own title and description are used (they fall back to the site's).
    openGraph: {
      type: "website",
      siteName: settings.organisation_name,
      locale: "en_GB",
      images: [
        {
          url: "/og-image.jpg",
          width: 1200,
          height: 630,
          alt: `${settings.organisation_name}: ${settings.tagline}`,
        },
      ],
    },
    twitter: { card: "summary_large_image", images: ["/og-image.jpg"] },
    // Ownership codes from Google Search Console and Bing Webmaster Tools (set in Vercel).
    verification: {
      ...(process.env.GOOGLE_SITE_VERIFICATION
        ? { google: process.env.GOOGLE_SITE_VERIFICATION }
        : {}),
      ...(process.env.BING_SITE_VERIFICATION
        ? { other: { "msvalidate.01": process.env.BING_SITE_VERIFICATION } }
        : {}),
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // This visit's one-time code: our inline script below only runs if it carries it.
  const nonce = (await headers()).get(NONCE_HEADER) ?? undefined;
  const settings = await getSiteSettings();
  const seo = (settings.default_seo ?? {}) as { description?: string };
  const structured = organisationJsonLd({
    site: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
    name: settings.organisation_name,
    description: seo.description ?? settings.tagline,
    phone: settings.phone,
    email: settings.email,
    address: settings.address,
    sameAs: socialEntries(settings.social_links).map(([, url]) => url),
  });
  return (
    <html lang="en-GB" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        {/* Must come first: checks risky page changes (see lib/security/trusted-types.ts). */}
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: TRUSTED_TYPES_BOOT_SCRIPT }} />
        {/* Applies saved accessibility choices before the page is shown (no flash). */}
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: A11Y_BOOT_SCRIPT }} />
        {/* Organisation name, logo and contacts for Google and Bing search results. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdString(structured) }}
        />
      </head>
      <body className="min-h-screen antialiased">
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        {children}
        <A11yMenu />
        <SiteAnalytics />
        <TranslateLoader />
      </body>
    </html>
  );
}

"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { analyticsPath, analyticsUrl, isMeasurementId } from "@/lib/analytics";
import { CONSENT_EVENT, readConsent } from "@/lib/consent";

const GA_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
const VERCEL = process.env.NEXT_PUBLIC_VERCEL_ANALYTICS === "1";

type VercelEvent = { type: string; url: string };
declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    va?: (...args: unknown[]) => void;
    vaq?: unknown[];
  }
}

/** Google's command queue: calls wait in dataLayer until Google's script has loaded. */
function ensureGtag() {
  if (window.gtag) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    // Google's script expects the arguments object itself.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
}

/**
 * Visitor statistics, public pages only (never the dashboard, care worker, family or learning areas).
 *  - Vercel Web Analytics: no cookies and no personal data, so it runs for everyone on the live site.
 *  - Google Analytics: only after the visitor allows "Analytics" in the cookie banner, and only
 *    when NEXT_PUBLIC_GA_MEASUREMENT_ID is set in Vercel. Never used for advertising.
 * Private tokens in addresses, query strings and #fragments are never sent.
 */
export function SiteAnalytics() {
  const pathname = usePathname();
  const [allowed, setAllowed] = useState(false);
  const [vercelReady, setVercelReady] = useState(false);
  const gaConfigured = useRef(false);

  useEffect(() => {
    setAllowed(!!readConsent()?.analytics);
    const sync = () => setAllowed(!!readConsent()?.analytics);
    window.addEventListener(CONSENT_EVENT, sync);
    return () => window.removeEventListener(CONSENT_EVENT, sync);
  }, []);

  // Vercel: set the privacy filter before its script loads, so even the first visit is filtered.
  useEffect(() => {
    if (!VERCEL) return;
    window.va =
      window.va ||
      function va(...args: unknown[]) {
        (window.vaq = window.vaq || []).push(args);
      };
    window.va("beforeSend", (event: VercelEvent) => {
      const url = analyticsUrl(event.url);
      return url ? { ...event, url } : null;
    });
    setVercelReady(true);
  }, []);

  const useGa = isMeasurementId(GA_ID) && allowed;

  // Google Analytics: one page view per page shown (including moves between pages without a reload).
  // On a private page Google's own switch stops it sending anything at all (clicks, scrolls…).
  const isPrivate = analyticsPath(pathname) === null;
  useEffect(() => {
    // Google's own off switch: on private pages, and as soon as permission is taken back.
    if (isMeasurementId(GA_ID))
      (window as unknown as Record<string, boolean>)[`ga-disable-${GA_ID}`] =
        !useGa || isPrivate;
    if (!useGa) return;
    if (isPrivate) return;
    ensureGtag();
    if (!gaConfigured.current) {
      window.gtag!("js", new Date());
      window.gtag!("config", GA_ID, {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
      });
      gaConfigured.current = true;
    }
    const url = analyticsUrl(window.location.href);
    if (!url) return;
    window.gtag!("event", "page_view", {
      page_location: url,
      page_path: analyticsPath(pathname) ?? undefined,
      page_title: document.title,
    });
  }, [useGa, pathname, isPrivate]);

  return (
    <>
      {VERCEL && vercelReady && (
        <Script
          id="vercel-analytics"
          src="/_vercel/insights/script.js"
          strategy="afterInteractive"
        />
      )}
      {useGa && !isPrivate && (
        <Script
          id="google-analytics"
          src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
          strategy="afterInteractive"
        />
      )}
    </>
  );
}

"use client";

import Link from "next/link";
import { useEffect } from "react";

/**
 * The friendly page people see if something goes wrong while loading a page.
 * No technical details are shown; the error is logged for the team.
 */
export function ErrorScreen({ reset, homeHref = "/", homeLabel = "Go to the homepage" }: { reset: () => void; homeHref?: string; homeLabel?: string }) {
  return (
    <div role="alert" className="mx-auto max-w-xl px-4 py-20 text-center">
      <p aria-hidden="true" className="font-display text-5xl font-bold tracking-[0.2em] text-brand-200">
        Oops
      </p>
      <h1 className="mt-4 text-3xl font-bold text-brand-900">Something went wrong</h1>
      <p className="mt-3 text-muted">
        Sorry, we couldn&apos;t load this page. This is usually a short connection problem. Please try again in a moment.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="min-h-12 rounded-full bg-brand-800 px-6 font-semibold text-white hover:bg-brand-700"
        >
          Try again
        </button>
        <Link
          href={homeHref}
          className="inline-flex min-h-12 items-center rounded-full border-2 border-brand-800 px-6 font-semibold text-brand-800 hover:bg-brand-50"
        >
          {homeLabel}
        </Link>
      </div>
      <p className="mt-8 text-sm text-muted">
        If it keeps happening, please{" "}
        <Link href="/contact" className="font-semibold text-brand-800 underline underline-offset-4">
          contact us
        </Link>
        .
      </p>
    </div>
  );
}

/** Logs the error to the browser console (and Vercel's logs on the server side) once. */
export function useLogError(error: Error & { digest?: string }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
}

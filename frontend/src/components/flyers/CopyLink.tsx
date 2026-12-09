"use client";

import { useState } from "react";

/** A link with a "Copy" button, for pasting into WhatsApp groups, Facebook posts or messages. */
export function CopyLink({
  url,
  label = "Flyer page link",
}: {
  url: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <label
        className="block text-sm font-medium text-brand-900"
        htmlFor="flyer-link"
      >
        {label}
      </label>
      <div className="mt-1 flex gap-2">
        <input
          id="flyer-link"
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-gray-50 px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopied(true);
              setTimeout(() => setCopied(false), 2500);
            } catch {
              setCopied(false);
            }
          }}
          className="inline-flex min-h-10 items-center rounded-full border border-gray-300 bg-white px-4 text-sm font-semibold text-brand-800 hover:bg-brand-50"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p aria-live="polite" className="sr-only">
        {copied ? "Link copied" : ""}
      </p>
    </div>
  );
}

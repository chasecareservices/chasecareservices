"use client";

export function PrintButton({ label = "Print or save as PDF" }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="inline-flex min-h-10 items-center rounded-full px-4 text-sm font-semibold text-brand-800 ring-2 ring-brand-800 hover:bg-brand-50">
      {label}
    </button>
  );
}

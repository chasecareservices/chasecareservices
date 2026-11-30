"use client";

/** Opens the browser's print window (to print or save as PDF). */
export function PrintButton({ children }: { children: React.ReactNode }) {
  return (
    <button type="button" onClick={() => window.print()} className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold text-brand-800 ring-1 ring-brand-200 hover:bg-brand-50 print:hidden">
      {children}
    </button>
  );
}

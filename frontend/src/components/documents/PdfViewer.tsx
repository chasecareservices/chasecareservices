"use client";

import { useEffect, useRef, useState } from "react";

const MAX_PAGES = 60;

/**
 * Shows a PDF as pages in the dashboard, on any computer or phone (Android phones have no
 * built-in PDF viewer for pages). The file is fetched through the dashboard's permission check.
 */
export function PdfViewer({ src, title }: { src: string; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<{ phase: "loading" | "ready" | "error"; pages?: number; shown?: number }>({ phase: "loading" });

  useEffect(() => {
    let cancelled = false;
    const container = box.current;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        const res = await fetch(src, { credentials: "same-origin" });
        if (!res.ok) throw new Error(String(res.status));
        const pdf = await pdfjs.getDocument({ data: new Uint8Array(await res.arrayBuffer()) }).promise;
        if (cancelled || !container) return;
        container.replaceChildren();
        const count = Math.min(pdf.numPages, MAX_PAGES);
        const width = container.clientWidth || 800;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        for (let i = 1; i <= count && !cancelled; i++) {
          const page = await pdf.getPage(i);
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: (width / base.width) * ratio });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.style.width = "100%";
          canvas.className = "mb-3 rounded-lg bg-white shadow-sm ring-1 ring-gray-200";
          canvas.setAttribute("role", "img");
          canvas.setAttribute("aria-label", `${title}, page ${i} of ${pdf.numPages}`);
          container.appendChild(canvas);
          await page.render({ canvas, viewport }).promise;
          setState({ phase: "ready", pages: pdf.numPages, shown: i });
        }
      } catch {
        if (!cancelled) setState({ phase: "error" });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [src, title]);

  return (
    <div>
      {state.phase === "loading" && <p role="status" className="mb-3 text-sm text-muted">Loading the PDF…</p>}
      {state.phase === "error" && (
        <p role="alert" className="mb-3 text-sm text-red-800">
          The PDF couldn&apos;t be shown here.{" "}
          <a href={src} target="_blank" rel="noopener" className="font-semibold underline">
            Open it in a new tab
          </a>{" "}
          or download it.
        </p>
      )}
      {state.phase === "ready" && state.pages! > MAX_PAGES && (
        <p className="mb-3 text-sm text-muted">Showing the first {MAX_PAGES} of {state.pages} pages. Download the file to see the rest.</p>
      )}
      <div ref={box} className="max-h-[75vh] overflow-auto rounded-xl bg-gray-100 p-3" />
      {state.phase === "ready" && (
        <p className="mt-2 text-xs text-muted">
          {state.pages} {state.pages === 1 ? "page" : "pages"} ·{" "}
          <a href={src} target="_blank" rel="noopener" className="underline">
            open full screen
          </a>
        </p>
      )}
    </div>
  );
}

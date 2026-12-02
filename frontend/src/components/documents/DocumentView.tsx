import { PdfViewer } from "@/components/documents/PdfViewer";
import { docxToHtml } from "@/lib/drive/convert";
import { downloadFile } from "@/lib/drive/google";
import { previewKind } from "@/lib/drive/preview";

/** A care plan document, shown on the page (caregivers and families view on screen only, no downloads). */
export async function DocumentView({ doc }: { doc: { id: string; name: string; mime_type: string; drive_file_id: string } }) {
  const kind = previewKind(doc.mime_type, doc.name);
  const src = `/api/documents/${doc.id}`;
  if (kind === "pdf") return <PdfViewer src={src} title={doc.name} />;
  // eslint-disable-next-line @next/next/no-img-element -- a private file streamed through the app
  if (kind === "image") return <img src={src} alt={doc.name} className="w-full rounded-xl border border-gray-200" />;
  if (kind === "word" || kind === "text") {
    try {
      const buf = await (await downloadFile(doc.drive_file_id)).arrayBuffer();
      if (kind === "text") return <pre className="whitespace-pre-wrap rounded-xl bg-white p-4 font-sans text-base ring-1 ring-gray-200">{new TextDecoder().decode(buf)}</pre>;
      const { html } = await docxToHtml(buf);
      return <div className="doc-preview rounded-xl bg-white p-4 text-base ring-1 ring-gray-200 sm:p-6" dangerouslySetInnerHTML={{ __html: html || "<p><em>This document is empty.</em></p>" }} />;
    } catch {
      return <p className="text-sm text-red-800">This document couldn&apos;t be loaded. Try again, or ask the office.</p>;
    }
  }
  return <p className="text-sm text-muted">This kind of file can&apos;t be shown in the app. Ask the office for the details.</p>;
}


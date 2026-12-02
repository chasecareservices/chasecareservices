import Link from "next/link";
import { notFound } from "next/navigation";
import { updateDocumentDetails } from "../actions";
import { deleteDocument } from "@/app/documents-actions";
import { ActionForm } from "@/components/admin/ActionForm";
import { Card, Notice, PageHeader, adminInput, formatDateTime } from "@/components/admin/ui";
import { DocumentUploader } from "@/components/documents/DocumentUploader";
import { PdfViewer } from "@/components/documents/PdfViewer";
import { requireStaff } from "@/lib/admin/session";
import { docxToHtml } from "@/lib/drive/convert";
import { CATEGORIES, categoryLabel, formatBytes } from "@/lib/drive/files";
import { downloadFile } from "@/lib/drive/google";
import { canEditInDashboard, previewKind } from "@/lib/drive/preview";

export const metadata = { title: "Document" };

const MESSAGES: Record<string, string> = {
  details: "Details saved.",
  edited: "Changes saved. The previous version is kept below.",
};

/** Reads a Word or text file for the preview. Returns null if Drive can't be reached. */
async function readForPreview(fileId: string, kind: "word" | "text") {
  try {
    const res = await downloadFile(fileId);
    const buf = await res.arrayBuffer();
    if (kind === "text") return { text: new TextDecoder().decode(buf).slice(0, 500_000) };
    return await docxToHtml(buf);
  } catch {
    return null;
  }
}

export default async function DocumentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { id } = await params;
  const { saved } = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const staff = await requireStaff();
  const { data: d } = await staff.supabase
    .from("care_documents")
    .select("id, client_id, worker_id, drive_file_id, name, mime_type, size_bytes, category, created_at, updated_at, uploader:profiles!care_documents_uploaded_by_fkey(full_name)")
    .eq("id", id)
    .maybeSingle();
  if (!d) notFound();

  const ownerKind = d.client_id ? "client" : "worker";
  const ownerId = (d.client_id ?? d.worker_id)!;
  const [{ data: owner }, { data: versions }] = await Promise.all([
    ownerKind === "client"
      ? staff.supabase.from("care_clients").select("full_name").eq("id", ownerId).maybeSingle()
      : staff.supabase.from("profiles").select("full_name").eq("id", ownerId).maybeSingle(),
    staff.supabase.from("care_document_versions").select("id, name, size_bytes, saved_at").eq("document_id", id).order("saved_at", { ascending: false }),
  ]);
  const backHref = ownerKind === "client" ? `/admin/care-clients/${ownerId}#documents` : `/admin/care-workers/${ownerId}#documents`;
  const canEdit = staff.can(ownerKind === "client" ? "clients.edit" : "workforce.edit");
  const kind = previewKind(d.mime_type, d.name);
  const preview = kind === "word" || kind === "text" ? await readForPreview(d.drive_file_id, kind) : null;
  const fileUrl = `/api/documents/${d.id}`;
  const by = d.uploader as unknown as { full_name: string | null } | null;

  return (
    <div className="space-y-6">
      <p className="text-sm">
        <Link href={backHref} className="font-semibold text-brand-700 underline">
          ← Back to {owner?.full_name ?? (ownerKind === "client" ? "the client" : "the care worker")}
        </Link>
      </p>
      <PageHeader
        title={d.name}
        intro={`${categoryLabel(d.category)} · ${formatBytes(Number(d.size_bytes))} · added ${formatDateTime(d.created_at)}${by?.full_name ? ` by ${by.full_name}` : ""}${d.updated_at ? ` · last changed ${formatDateTime(d.updated_at)}` : ""}`}
        actions={
          <div className="flex flex-wrap gap-2">
            {canEdit && canEditInDashboard(kind) && (
              <Link href={`/admin/documents/${d.id}/edit`} className="inline-flex min-h-11 items-center rounded-full bg-brand-800 px-5 text-sm font-semibold text-white hover:bg-brand-700">
                Edit document
              </Link>
            )}
            <a href={`${fileUrl}?download=1`} className="inline-flex min-h-11 items-center rounded-full border-2 border-brand-800 px-5 text-sm font-semibold text-brand-800 hover:bg-brand-50">
              Download
            </a>
          </div>
        }
      />
      {saved && MESSAGES[saved] && <Notice>{MESSAGES[saved]}</Notice>}
      {ownerKind === "client" && (
        <p className={`rounded-xl px-4 py-3 text-sm font-semibold ${d.category === "care_plan" ? "bg-green-50 text-green-900 ring-1 ring-green-200" : "bg-gray-50 text-gray-700 ring-1 ring-gray-200"}`}>
          {d.category === "care_plan"
            ? "✓ Shared: the family and the assigned caregivers can read this in their apps (view only)."
            : "Office only. To share it with the family and caregivers, change the category to “Care plan” below."}
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Card title="Preview">
          {kind === "pdf" && <PdfViewer src={fileUrl} title={d.name} />}
          {kind === "image" && (
            // eslint-disable-next-line @next/next/no-img-element -- a private file streamed through the dashboard
            <img src={fileUrl} alt={`Preview of ${d.name}`} className="mx-auto max-h-[75vh] w-auto rounded-xl border border-gray-200" />
          )}
          {kind === "word" &&
            (preview && "html" in preview ? (
              <>
                {preview.pictures > 0 && (
                  <p className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
                    This document has {preview.pictures === 1 ? "a picture" : `${preview.pictures} pictures`}, which {preview.pictures === 1 ? "isn't" : "aren't"} shown here. Download it to see {preview.pictures === 1 ? "it" : "them"}.
                  </p>
                )}
                <div className="doc-preview max-h-[75vh] overflow-auto rounded-xl border border-gray-200 bg-white p-6 sm:p-10" dangerouslySetInnerHTML={{ __html: preview.html || "<p><em>This document is empty.</em></p>" }} />
              </>
            ) : (
              <p className="text-sm text-red-800">The preview couldn&apos;t be loaded from Google Drive. Try again, or download the file.</p>
            ))}
          {kind === "text" &&
            (preview && "text" in preview ? (
              <pre className="max-h-[75vh] overflow-auto whitespace-pre-wrap rounded-xl border border-gray-200 bg-white p-6 font-sans text-sm">{preview.text}</pre>
            ) : (
              <p className="text-sm text-red-800">The preview couldn&apos;t be loaded from Google Drive. Try again, or download the file.</p>
            ))}
          {kind === "none" && (
            <p className="text-sm text-muted">
              This kind of file (for example older Word .doc, Excel or iPhone HEIC photos) can&apos;t be shown in the browser. Use <strong>Download</strong> to open it on your computer.
            </p>
          )}
        </Card>

        <div className="space-y-6">
          {canEdit && (
            <Card title="Details">
              <ActionForm action={updateDocumentDetails} submitLabel="Save details" inline>
                <input type="hidden" name="id" value={d.id} />
                <div className="space-y-3">
                  <label className="block text-sm font-medium text-brand-900">
                    Name
                    <input name="name" required maxLength={200} defaultValue={d.name} className={adminInput} />
                  </label>
                  <label className="block text-sm font-medium text-brand-900">
                    Category
                    {ownerKind === "client" && (
                      <span className="block text-xs font-normal text-muted">&ldquo;Care plan&rdquo; is shared (view only) with the family and the assigned caregivers. Other categories are office-only.</span>
                    )}
                    <select name="category" defaultValue={d.category} className={adminInput}>
                      {CATEGORIES[ownerKind].map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </ActionForm>
            </Card>
          )}

          {canEdit && (
            <Card title="Upload a corrected version">
              <p className="mb-3 text-sm text-muted">
                {canEditInDashboard(kind) ? "Or edit it here with Edit document. " : "PDFs and photos can't be edited in the browser. "}
                The current file is kept as a previous version.
              </p>
              <DocumentUploader ownerKind={ownerKind} ownerId={ownerId} categories={CATEGORIES[ownerKind]} replaceId={d.id} label="Choose the corrected file" />
            </Card>
          )}

          <Card title="Previous versions">
            {!versions?.length ? (
              <p className="text-sm text-muted">None yet. When the document is edited or replaced, earlier copies appear here.</p>
            ) : (
              <ul className="divide-y divide-gray-100 text-sm">
                {versions.map((v) => (
                  <li key={v.id} className="py-2">
                    <a href={`${fileUrl}?version=${v.id}&download=1`} className="font-semibold text-brand-800 underline">
                      {v.name}
                    </a>
                    <span className="block text-xs text-muted">
                      {formatBytes(Number(v.size_bytes))} · replaced {formatDateTime(v.saved_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {canEdit && (
            <Card title="Remove">
              <ActionForm action={deleteDocument} submitLabel="Remove document" secondary confirm={`Remove "${d.name}" and its previous versions? They go to the Google Drive bin for 30 days.`}>
                <input type="hidden" name="id" value={d.id} />
                <input type="hidden" name="back" value={backHref} />
              </ActionForm>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

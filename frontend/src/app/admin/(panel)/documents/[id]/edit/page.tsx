import Link from "next/link";
import { notFound } from "next/navigation";
import { Notice, PageHeader } from "@/components/admin/ui";
import { DocumentEditor } from "@/components/documents/DocumentEditor";
import { requireStaff } from "@/lib/admin/session";
import { docxToHtml } from "@/lib/drive/convert";
import { downloadFile } from "@/lib/drive/google";
import { canEditInDashboard, previewKind } from "@/lib/drive/preview";

export const metadata = { title: "Edit document" };

export default async function EditDocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const staff = await requireStaff();
  const { data: d } = await staff.supabase.from("care_documents").select("id, client_id, worker_id, drive_file_id, name, mime_type").eq("id", id).maybeSingle();
  if (!d) notFound();
  const kind = previewKind(d.mime_type, d.name);
  const back = `/admin/documents/${d.id}`;
  const canEdit = staff.can(d.client_id ? "clients.edit" : "workforce.edit");
  if (!canEdit || !canEditInDashboard(kind)) {
    return (
      <div className="space-y-4">
        <PageHeader title="This document can't be edited here" />
        <p>{canEdit ? "Only Word (.docx) and text documents can be edited in the dashboard. Upload a corrected version instead." : "You don't have permission to edit this document."}</p>
        <Link href={back} className="font-semibold text-brand-700 underline">
          Back to the document
        </Link>
      </div>
    );
  }

  let initial = "";
  let pictures = 0;
  try {
    const buf = await (await downloadFile(d.drive_file_id)).arrayBuffer();
    if (kind === "word") ({ html: initial, pictures } = await docxToHtml(buf));
    else initial = new TextDecoder().decode(buf);
  } catch {
    return (
      <div className="space-y-4">
        <PageHeader title={`Edit ${d.name}`} />
        <Notice tone="error">The document couldn&apos;t be loaded from Google Drive. Please try again.</Notice>
        <Link href={back} className="font-semibold text-brand-700 underline">
          Back to the document
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <p className="text-sm">
        <Link href={back} className="font-semibold text-brand-700 underline">
          ← Back to the document
        </Link>
      </p>
      <PageHeader
        title={`Edit ${d.name}`}
        intro="Saving creates a new version. The current file is kept under Previous versions, so nothing is lost."
      />
      {kind === "word" && (
        <Notice tone="info">
          The text, headings, bold, lists and tables are kept. Page layout, fonts{pictures ? `, and the ${pictures === 1 ? "picture" : `${pictures} pictures`} in this file,` : ""} are simplified in the saved copy; the original stays under Previous versions.
        </Notice>
      )}
      <DocumentEditor id={d.id} kind={kind as "word" | "text"} initial={initial} backHref={back} />
    </div>
  );
}

import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/admin/session";
import { downloadFile } from "@/lib/drive/google";

const UUID = /^[0-9a-f-]{36}$/;

/**
 * Opens a document (or one of its previous versions). Office staff only, and only
 * documents their role may see. ?download=1 saves it instead of showing it.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const versionId = req.nextUrl.searchParams.get("version");
  const download = req.nextUrl.searchParams.get("download") === "1";
  const session = await getSession();
  if (session.kind !== "user" || !session.isStaff || !UUID.test(id) || (versionId && !UUID.test(versionId))) return new NextResponse("Not found", { status: 404 });
  if (session.mfaRequired && session.currentLevel !== "aal2") return new NextResponse("Two-step verification needed", { status: 403 });

  // Row Level Security decides: only documents (and versions) this person may see are found.
  const { data: doc } = versionId
    ? await session.supabase.from("care_document_versions").select("drive_file_id, name, mime_type").eq("id", versionId).eq("document_id", id).maybeSingle()
    : await session.supabase.from("care_documents").select("drive_file_id, name, mime_type").eq("id", id).maybeSingle();
  if (!doc) return new NextResponse("Not found", { status: 404 });
  try {
    const file = await downloadFile(doc.drive_file_id);
    const pdf = doc.mime_type === "application/pdf";
    const inline = !download && (pdf || /^(image\/(jpeg|png|webp)|text\/plain)$/.test(doc.mime_type));
    const ascii = doc.name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "'");
    console.info(`[documents] ${session.user.id} opened ${id}${versionId ? ` (version ${versionId})` : ""}`);
    return new NextResponse(file.body, {
      headers: {
        "Content-Type": doc.mime_type,
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(doc.name)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        // PDFs are shown in the dashboard's own viewer frame (the browser's PDF viewer
        // doesn't run in a sandbox). Everything else is sandboxed.
        ...(pdf && inline ? { "X-Frame-Options": "SAMEORIGIN", "Content-Security-Policy": "frame-ancestors 'self'" } : { "Content-Security-Policy": "sandbox" }),
      },
    });
  } catch {
    return new NextResponse("This file couldn't be opened from Google Drive. Please try again.", { status: 502 });
  }
}

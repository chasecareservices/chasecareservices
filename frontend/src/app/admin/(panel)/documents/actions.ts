"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/admin/session";
import { editorToDocx, type EditorNode } from "@/lib/drive/convert";
import { DriveError, ownerFolder, trashFile, uploadBuffer } from "@/lib/drive/google";
import { CATEGORIES } from "@/lib/drive/files";
import { DOCX_MIME, editedName, previewKind } from "@/lib/drive/preview";

type Result = { error: string } | undefined;
const UUID = /^[0-9a-f-]{36}$/;

async function staffSession() {
  const session = await getSession();
  if (session.kind !== "user" || !session.isStaff) return null;
  if (session.mfaRequired && session.currentLevel !== "aal2") return null;
  return session;
}

/** Rename a document or change its category. */
export async function updateDocumentDetails(formData: FormData): Promise<Result> {
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const category = String(formData.get("category") ?? "");
  const session = await staffSession();
  if (!session || !UUID.test(id)) return { error: "You don't have permission to change this document." };
  if (!name) return { error: "Give the document a name." };
  if (category && ![...CATEGORIES.client, ...CATEGORIES.worker].some((c) => c.value === category)) return { error: "Choose a category from the list." };
  const { error } = await session.supabase.rpc("update_document_details", { doc: id, new_name: name.slice(0, 200), new_category: category });
  if (error) return { error: /permission/i.test(error.message) ? "You don't have permission to change this document." : "The changes couldn't be saved. Please try again." };
  revalidatePath("/admin", "layout");
  redirect(`/admin/documents/${id}?saved=details`);
}

/** Saves a document edited in the dashboard as a new version (the old one is kept). */
export async function saveDocumentEdit(input: { id: string; docJson?: string; text?: string }): Promise<{ error: string } | { ok: true }> {
  const session = await staffSession();
  if (!session || !UUID.test(input.id)) return { error: "You don't have permission to change this document." };
  const { data: d } = await session.supabase.from("care_documents").select("id, client_id, worker_id, name, mime_type").eq("id", input.id).maybeSingle();
  if (!d) return { error: "That document wasn't found." };
  const kind = previewKind(d.mime_type, d.name);
  if (kind !== "word" && kind !== "text") return { error: "Only Word and text documents can be edited here. Upload a corrected version instead." };

  let data: Uint8Array;
  if (kind === "word") {
    if (typeof input.docJson !== "string" || input.docJson.length > 2_000_000) return { error: "The document is too long to save here." };
    let doc: EditorNode;
    try {
      doc = JSON.parse(input.docJson) as EditorNode;
    } catch {
      return { error: "The changes couldn't be read. Please try again." };
    }
    if (!doc || doc.type !== "doc") return { error: "The changes couldn't be read. Please try again." };
    data = new Uint8Array(await editorToDocx(doc, d.name));
  } else {
    if (typeof input.text !== "string" || input.text.length > 1_000_000) return { error: "The document is too long to save here." };
    data = new TextEncoder().encode(input.text);
  }
  if (!data.byteLength) data = new TextEncoder().encode(" ");

  const name = editedName(d.name, kind);
  const mime = kind === "word" ? DOCX_MIME : "text/plain";
  let fileId: string | null = null;
  try {
    const ownerKind = d.client_id ? "client" : "worker";
    const ownerId = (d.client_id ?? d.worker_id)!;
    const { data: owner } =
      ownerKind === "client"
        ? await session.supabase.from("care_clients").select("full_name").eq("id", ownerId).maybeSingle()
        : await session.supabase.from("profiles").select("full_name").eq("id", ownerId).maybeSingle();
    const folderId = await ownerFolder(ownerKind, ownerId, owner?.full_name ?? "Unnamed");
    fileId = await uploadBuffer({ folderId, name, mime, data, nonce: randomBytes(16).toString("hex") });
    const { error } = await session.supabase.rpc("replace_document_file", { doc: d.id, new_file: fileId, new_name: name, new_mime: mime, new_size: data.byteLength });
    if (error) throw new Error(/permission/i.test(error.message) ? "You don't have permission to change this document." : "The changes couldn't be saved. Please try again.");
  } catch (e) {
    if (fileId) await trashFile(fileId).catch(() => undefined);
    return { error: e instanceof DriveError || e instanceof Error ? e.message : "The changes couldn't be saved. Please try again." };
  }
  revalidatePath("/admin", "layout");
  return { ok: true };
}

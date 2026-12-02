/** How a document can be shown and changed in the dashboard. No server code: unit tested. */

export type PreviewKind = "pdf" | "image" | "word" | "text" | "none";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** What kind of preview a file gets, from its type (or its name when the type is missing). */
export function previewKind(mime: string, name = ""): PreviewKind {
  const n = name.toLowerCase();
  if (mime === "application/pdf" || n.endsWith(".pdf")) return "pdf";
  // HEIC photos only display in Safari, so they're downloaded instead.
  if (/^image\/(jpeg|png|webp)$/.test(mime) || /\.(jpe?g|png|webp)$/.test(n)) return "image";
  if (mime === DOCX || n.endsWith(".docx")) return "word";
  if (mime === "text/plain" || n.endsWith(".txt")) return "text";
  return "none";
}

/** Word (.docx) and text files can be edited in the dashboard; others are replaced by uploading. */
export const canEditInDashboard = (kind: PreviewKind) => kind === "word" || kind === "text";

/** The saved file's name: keeps the original name but makes sure it ends in .docx or .txt. */
export function editedName(name: string, kind: "word" | "text") {
  const ext = kind === "word" ? ".docx" : ".txt";
  const base = name.replace(/\.(docx?|txt)$/i, "");
  return `${base || "document"}${ext}`.slice(0, 200);
}

export const DOCX_MIME = DOCX;

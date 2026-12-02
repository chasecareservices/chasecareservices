"use client";

import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { saveDocumentEdit } from "@/app/admin/(panel)/documents/actions";

function ToolButton({ editor, active, onClick, label, children }: { editor: Editor; active?: boolean; onClick: () => void; label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      title={label}
      disabled={!editor.isEditable}
      className={`inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg px-2.5 text-sm font-semibold ${active ? "bg-brand-800 text-white" : "text-brand-900 hover:bg-brand-100"}`}
    >
      {children}
    </button>
  );
}

/** Edits a Word or text document in the dashboard and saves it as a new version. */
export function DocumentEditor({ id, kind, initial, backHref }: { id: string; kind: "word" | "text"; initial: string; backHref: string }) {
  const router = useRouter();
  const [text, setText] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit.configure({ link: { openOnClick: false } }), Table.configure({ resizable: false }), TableRow, TableHeader, TableCell],
    content: kind === "word" ? initial : "",
    editorProps: { attributes: { "aria-label": "Document text", class: "doc-content" } },
    onUpdate: () => setDirty(true),
  });

  async function save() {
    setSaving(true);
    setError(null);
    const result =
      kind === "word" ? await saveDocumentEdit({ id, docJson: JSON.stringify(editor?.getJSON() ?? { type: "doc" }) }) : await saveDocumentEdit({ id, text });
    setSaving(false);
    if ("error" in result) return setError(result.error);
    setDirty(false);
    router.push(`/admin/documents/${id}?saved=edited`);
    router.refresh();
  }

  const toolbar = editor && kind === "word" && (
    <div role="toolbar" aria-label="Formatting" className="sticky top-16 z-10 flex flex-wrap gap-1 rounded-t-xl border border-b-0 border-gray-200 bg-brand-50 p-2">
      <ToolButton editor={editor} label="Heading" active={editor.isActive("heading", { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>
        H
      </ToolButton>
      <ToolButton editor={editor} label="Subheading" active={editor.isActive("heading", { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>
        h
      </ToolButton>
      <ToolButton editor={editor} label="Bold" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}>
        <strong>B</strong>
      </ToolButton>
      <ToolButton editor={editor} label="Italic" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}>
        <em>I</em>
      </ToolButton>
      <ToolButton editor={editor} label="Underline" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}>
        <span className="underline">U</span>
      </ToolButton>
      <ToolButton editor={editor} label="Bullet list" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}>
        • List
      </ToolButton>
      <ToolButton editor={editor} label="Numbered list" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
        1. List
      </ToolButton>
      <ToolButton editor={editor} label="Insert table" onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>
        Table
      </ToolButton>
      {editor.isActive("table") && (
        <>
          <ToolButton editor={editor} label="Add row" onClick={() => editor.chain().focus().addRowAfter().run()}>
            + Row
          </ToolButton>
          <ToolButton editor={editor} label="Add column" onClick={() => editor.chain().focus().addColumnAfter().run()}>
            + Column
          </ToolButton>
          <ToolButton editor={editor} label="Delete row" onClick={() => editor.chain().focus().deleteRow().run()}>
            − Row
          </ToolButton>
          <ToolButton editor={editor} label="Delete table" onClick={() => editor.chain().focus().deleteTable().run()}>
            Remove table
          </ToolButton>
        </>
      )}
      <span className="mx-1 w-px bg-gray-300" aria-hidden="true" />
      <ToolButton editor={editor} label="Undo" onClick={() => editor.chain().focus().undo().run()}>
        ↶ Undo
      </ToolButton>
      <ToolButton editor={editor} label="Redo" onClick={() => editor.chain().focus().redo().run()}>
        ↷ Redo
      </ToolButton>
    </div>
  );

  return (
    <div className="space-y-4">
      {kind === "word" ? (
        <div className="doc-editor">
          {toolbar}
          <div className="rounded-b-xl border border-gray-200 bg-white p-6 sm:p-10">{editor ? <EditorContent editor={editor} /> : <p className="text-muted">Loading the editor…</p>}</div>
        </div>
      ) : (
        <label className="block text-sm font-medium text-brand-900">
          Document text
          <textarea
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setDirty(true);
            }}
            rows={24}
            className="mt-1 block w-full rounded-xl border border-gray-300 bg-white p-4 font-mono text-sm"
          />
        </label>
      )}
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={save} disabled={saving || !dirty} className="inline-flex min-h-11 items-center rounded-full bg-brand-800 px-6 font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
          {saving ? "Saving…" : "Save changes"}
        </button>
        <a
          href={backHref}
          onClick={(e) => {
            if (dirty && !window.confirm("Leave without saving your changes?")) e.preventDefault();
          }}
          className="inline-flex min-h-11 items-center rounded-full px-5 font-semibold text-brand-800 ring-1 ring-brand-300 hover:bg-brand-50"
        >
          Cancel
        </a>
        <span className="text-sm text-muted">{dirty ? "Unsaved changes" : "No changes yet"}</span>
      </div>
    </div>
  );
}

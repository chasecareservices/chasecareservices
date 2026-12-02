import "server-only";
import { AlignmentType, Document, HeadingLevel, LevelFormat, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import mammoth from "mammoth";
import sanitizeHtml from "sanitize-html";

/**
 * Word documents in the dashboard: turned into a readable (and editable) page, and the
 * edited page turned back into a Word file. Pictures and page layout are not kept in the
 * editable copy; the original stays as a previous version.
 */

const ALLOWED = {
  allowedTags: ["p", "h1", "h2", "h3", "h4", "strong", "b", "em", "i", "u", "s", "ul", "ol", "li", "table", "thead", "tbody", "tr", "th", "td", "br", "a", "blockquote", "hr"],
  allowedAttributes: { a: ["href"], td: ["colspan", "rowspan"], th: ["colspan", "rowspan"] },
  allowedSchemes: ["https", "http", "mailto", "tel"],
} satisfies sanitizeHtml.IOptions;

/** A Word (.docx) file as safe HTML, plus how many pictures were left out. */
export async function docxToHtml(file: ArrayBuffer): Promise<{ html: string; pictures: number }> {
  const result = await mammoth.convertToHtml({ buffer: Buffer.from(file) });
  const pictures = (result.value.match(/<img\b/g) ?? []).length;
  return { html: sanitizeHtml(result.value, ALLOWED), pictures };
}

/** Cleans HTML coming back from the editor (never trust the browser). */
export const cleanHtml = (html: string) => sanitizeHtml(html, ALLOWED);

/* ---------- Editor content (TipTap JSON) → Word ---------- */

export type EditorNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: EditorNode[];
  text?: string;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
};

const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4];

function runs(nodes: EditorNode[] | undefined): TextRun[] {
  const out: TextRun[] = [];
  for (const n of nodes ?? []) {
    if (n.type === "hardBreak") out.push(new TextRun({ break: 1 }));
    if (n.type !== "text" || !n.text) continue;
    const m = new Set((n.marks ?? []).map((x) => x.type));
    out.push(new TextRun({ text: n.text, bold: m.has("bold"), italics: m.has("italic"), underline: m.has("underline") ? {} : undefined, strike: m.has("strike") }));
  }
  return out;
}

type Block = Paragraph | Table;

function blocks(nodes: EditorNode[] | undefined, ctx: { list?: { ordered: boolean; level: number; instance: number } }, counter: { lists: number }): Block[] {
  const out: Block[] = [];
  for (const n of nodes ?? []) {
    switch (n.type) {
      case "paragraph":
        out.push(
          new Paragraph({
            children: runs(n.content),
            ...(ctx.list
              ? ctx.list.ordered
                ? { numbering: { reference: "ordered", level: ctx.list.level, instance: ctx.list.instance } }
                : { bullet: { level: ctx.list.level } }
              : {}),
          }),
        );
        break;
      case "heading": {
        const level = Math.min(Math.max(Number(n.attrs?.level ?? 1), 1), 4);
        out.push(new Paragraph({ heading: HEADINGS[level - 1], children: runs(n.content) }));
        break;
      }
      case "bulletList":
      case "orderedList": {
        const ordered = n.type === "orderedList";
        const level = ctx.list ? Math.min(ctx.list.level + 1, 8) : 0;
        const instance = ordered && !ctx.list ? ++counter.lists : (ctx.list?.instance ?? 0);
        for (const item of n.content ?? []) out.push(...blocks(item.content, { list: { ordered, level, instance } }, counter));
        break;
      }
      case "blockquote":
        for (const b of blocks(n.content, ctx, counter)) out.push(b);
        break;
      case "horizontalRule":
        out.push(new Paragraph({ border: { bottom: { style: "single", size: 6, color: "BBBBBB", space: 1 } }, children: [] }));
        break;
      case "table":
        out.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: (n.content ?? []).map(
              (row) =>
                new TableRow({
                  children: (row.content ?? []).map((cell) => {
                    const inner = blocks(cell.content, {}, counter).filter((b): b is Paragraph => b instanceof Paragraph);
                    return new TableCell({
                      columnSpan: Number(cell.attrs?.colspan ?? 1) || 1,
                      rowSpan: Number(cell.attrs?.rowspan ?? 1) || 1,
                      children: inner.length ? inner : [new Paragraph("")],
                      shading: cell.type === "tableHeader" ? { fill: "EFEDFF" } : undefined,
                    });
                  }),
                }),
            ),
          }),
        );
        break;
      default:
        // Anything unexpected is kept as plain text rather than lost.
        if (n.content) out.push(...blocks(n.content, ctx, counter));
        else if (n.text) out.push(new Paragraph({ children: runs([n]) }));
    }
  }
  return out;
}

/** The edited document as a Word (.docx) file. */
export async function editorToDocx(doc: EditorNode, title: string): Promise<Buffer> {
  const children = blocks(doc.content, {}, { lists: 0 });
  const file = new Document({
    title,
    creator: "Chase Care Services",
    styles: { default: { document: { run: { font: "Calibri", size: 22 } } } },
    numbering: {
      config: [
        {
          reference: "ordered",
          levels: Array.from({ length: 9 }, (_, level) => ({
            level,
            format: [LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER, LevelFormat.LOWER_ROMAN][level % 3],
            text: `%${level + 1}.`,
            alignment: AlignmentType.START,
            style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
          })),
        },
      ],
    },
    sections: [{ children: children.length ? children : [new Paragraph("")] }],
  });
  return Packer.toBuffer(file);
}

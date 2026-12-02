import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { docxToHtml, editorToDocx, cleanHtml } = await import("./convert");

const doc = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Care plan for Mr Mensah" }] },
    { type: "paragraph", content: [{ type: "text", text: "Likes " }, { type: "text", text: "tea at 4pm", marks: [{ type: "bold" }] }] },
    { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Help with washing" }] }] }] },
    { type: "orderedList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Morning medicine" }] }] }] },
    {
      type: "table",
      content: [
        { type: "tableRow", content: [{ type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "Time" }] }] }, { type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "Task" }] }] }] },
        { type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "08:00" }] }] }, { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "Breakfast" }] }] }] },
      ],
    },
  ],
};

describe("Word round trip", () => {
  it("keeps headings, bold text, lists and tables", async () => {
    const file = await editorToDocx(doc, "Care plan");
    expect(file.subarray(0, 2).toString()).toBe("PK"); // a real .docx (zip) file
    const { html } = await docxToHtml(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
    expect(html).toContain("<h1>Care plan for Mr Mensah</h1>");
    expect(html).toContain("<strong>tea at 4pm</strong>");
    expect(html).toMatch(/<li>(<p>)?Help with washing/);
    expect(html).toMatch(/<li>(<p>)?Morning medicine/);
    expect(html).toContain("Breakfast");
  });
});

describe("cleanHtml", () => {
  it("removes scripts, styles and event handlers", () => {
    const out = cleanHtml('<p onclick="x()">Hi<script>alert(1)</script><img src="x" onerror="y()"></p><a href="javascript:z()">link</a>');
    expect(out).toBe("<p>Hi</p><a>link</a>");
  });
});
